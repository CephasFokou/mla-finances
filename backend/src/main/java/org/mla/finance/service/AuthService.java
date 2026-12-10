package org.mla.finance.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.exception.AuthenticationFailedException;
import org.mla.finance.exception.ConflictException;
import org.mla.finance.reminder.whatsapp.KapsoClient;
import org.mla.finance.reminder.whatsapp.KapsoProperties;
import org.mla.finance.reminder.whatsapp.WhatsAppChannel;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.web.dto.ActivateAccountRequest;
import org.mla.finance.web.dto.AuthResponse;
import org.mla.finance.web.dto.CurrentUserResponse;
import org.mla.finance.web.dto.ForgotPasswordRequest;
import org.mla.finance.web.dto.LoginCodeRequest;
import org.mla.finance.web.dto.LoginCodeVerifyRequest;
import org.mla.finance.web.dto.LoginRequest;
import org.mla.finance.web.dto.ResetPasswordRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

/**
 * Authentification RG-18 : le backend émet et vérifie ses propres JWT (voir JwtService), pas de
 * fournisseur d'identité externe. Couvre le login, l'activation d'un compte invité (premier mot de
 * passe), et les DEUX parcours de réinitialisation demandés par Cephas : "mot de passe oublié"
 * en libre-service, et réinitialisation déclenchée par un super admin (adminResetPassword,
 * appelé depuis UserController) — les deux partagent le même mécanisme de jeton de
 * réinitialisation à usage unique, seul le déclencheur diffère.
 * <p>
 * forgotPassword ne renvoie jamais d'erreur ni de statut différent selon que l'email existe ou
 * non (RG implicite : ne jamais permettre l'énumération des comptes via ce endpoint public).
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    /** Volontairement plus court que les 7 jours de l'invitation initiale : un lien de réinitialisation
     *  circule par email à un instant précis, une invitation doit rester valable le temps que l'invité
     *  la traite. */
    private static final long RESET_TOKEN_VALIDITY_MINUTES = 60;

    /** Connexion par code : 6 chiffres, 10 minutes, 5 essais, un nouveau code au plus toutes les 60 secondes. */
    static final long LOGIN_CODE_VALIDITY_MINUTES = 10;
    static final int LOGIN_CODE_MAX_ATTEMPTS = 5;
    static final long LOGIN_CODE_RESEND_SECONDS = 60;
    private static final String LOGIN_CODE_INVALID = "Code incorrect ou expiré. Demandez un nouveau code.";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final EmailService emailService;
    private final AuditLogService auditLogService;
    private final MemberAccountService memberAccountService;
    private final KapsoClient kapsoClient;
    private final KapsoProperties kapsoProperties;

    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email())
            .orElseThrow(() -> new AuthenticationFailedException("Adresse email ou mot de passe incorrect."));

        if (user.getStatus() != UserStatus.ACTIVE
            || user.getPasswordHash() == null
            || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new AuthenticationFailedException("Adresse email ou mot de passe incorrect.");
        }

        user.setLastLoginAt(Instant.now());
        JwtService.IssuedToken issued = jwtService.issue(user);
        auditLogService.record("USER", user.getId(), "LOGIN", "Connexion de " + user.getFullName());
        return AuthResponse.of(issued, user);
    }

    public AuthResponse activate(ActivateAccountRequest request) {
        User user = userRepository.findByInvitationToken(request.token())
            .orElseThrow(() -> new AuthenticationFailedException("Lien d'invitation invalide ou déjà utilisé."));

        if (user.getInvitationExpiresAt() == null || user.getInvitationExpiresAt().isBefore(Instant.now())) {
            throw new AuthenticationFailedException(
                "Ce lien d'invitation a expiré. Demandez à un administrateur de vous renvoyer une invitation.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setStatus(UserStatus.ACTIVE);
        user.setInvitationToken(null);
        user.setInvitationExpiresAt(null);
        user.setLastLoginAt(Instant.now());

        JwtService.IssuedToken issued = jwtService.issue(user);
        auditLogService.record("USER", user.getId(), "ACTIVATE", "Compte de " + user.getFullName() + " activé");
        return AuthResponse.of(issued, user);
    }

    public void forgotPassword(ForgotPasswordRequest request) {
        userRepository.findByEmailIgnoreCase(request.email())
            .filter(user -> user.getStatus() == UserStatus.ACTIVE)
            .ifPresent(user -> {
                issueResetToken(user);
                auditLogService.record("USER", user.getId(), "FORGOT_PASSWORD",
                    "Demande de réinitialisation de mot de passe pour " + user.getFullName());
            });
        // Toujours la même réponse côté contrôleur (204), que l'email existe ou non, actif ou non.
    }

    public AuthResponse resetPassword(ResetPasswordRequest request) {
        User user = userRepository.findByPasswordResetToken(request.token())
            .orElseThrow(() -> new AuthenticationFailedException("Lien de réinitialisation invalide ou déjà utilisé."));

        if (user.getPasswordResetTokenExpiresAt() == null || user.getPasswordResetTokenExpiresAt().isBefore(Instant.now())) {
            throw new AuthenticationFailedException("Ce lien de réinitialisation a expiré. Demandez un nouveau lien.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setPasswordResetToken(null);
        user.setPasswordResetTokenExpiresAt(null);

        JwtService.IssuedToken issued = jwtService.issue(user);
        auditLogService.record("USER", user.getId(), "RESET_PASSWORD", "Mot de passe réinitialisé pour " + user.getFullName());
        return AuthResponse.of(issued, user);
    }

    /**
     * Envoie un code de connexion à 6 chiffres, par email ou par WhatsApp selon ce qui a été saisi. Comptes
     * concernés : tout compte actif, et un compte membre encore en attente d'invitation (le code prouve l'accès à
     * l'email ou au WhatsApp, comme le lien d'invitation). Par WhatsApp : seulement les membres actifs, retrouvés par
     * le numéro de leur fiche. Rien n'est dit à l'appelant (même réponse dans tous les cas) ; un nouveau code n'est
     * émis qu'après 60 secondes.
     */
    public void requestLoginCode(LoginCodeRequest request) {
        String identifier = request.value();
        boolean byWhatsApp = isPhone(identifier);
        if (byWhatsApp && !kapsoProperties.isLoginCodeReady()) {
            return;
        }
        // Pas encore de compte : un membre dont la fiche porte cet email (ou ce numéro) en a un par défaut, ouvert ici.
        Optional<User> account = byWhatsApp
            ? memberAccountService.findByPhone(identifier, true)
            : userRepository.findByEmailIgnoreCase(identifier).or(() -> memberAccountService.openOnFirstCode(identifier));
        account
            .filter(AuthService::canUseLoginCode)
            .filter(user -> user.getLoginCodeSentAt() == null
                || user.getLoginCodeSentAt().isBefore(Instant.now().minusSeconds(LOGIN_CODE_RESEND_SECONDS)))
            .ifPresent(user -> {
                String code = String.format("%06d", RANDOM.nextInt(1_000_000));
                user.setLoginCodeHash(passwordEncoder.encode(code));
                user.setLoginCodeExpiresAt(Instant.now().plus(LOGIN_CODE_VALIDITY_MINUTES, ChronoUnit.MINUTES));
                user.setLoginCodeSentAt(Instant.now());
                user.setLoginCodeAttempts(0);
                if (byWhatsApp) {
                    sendByWhatsApp(user, code);
                } else {
                    emailService.sendLoginCodeEmail(user, code, LOGIN_CODE_VALIDITY_MINUTES);
                    auditLogService.record("USER", user.getId(), "LOGIN_CODE_SENT", "Code de connexion envoyé à " + user.getFullName());
                }
            });
    }

    private void sendByWhatsApp(User user, String code) {
        String to = WhatsAppChannel.normalize(user.getDonor().getPhone());
        KapsoClient.Result result = kapsoClient.sendLoginCode(to, kapsoProperties.getTemplateLoginCode(), code);
        if (result.sent()) {
            auditLogService.record("USER", user.getId(), "LOGIN_CODE_SENT",
                "Code de connexion envoyé par WhatsApp à " + user.getFullName());
        } else {
            // Rien n'est parti : le membre peut redemander tout de suite.
            user.setLoginCodeSentAt(null);
            log.warn("Code de connexion WhatsApp non envoyé (compte {}) : {}", user.getId(), result.error());
        }
    }

    /** Pas d'arobase : c'est un numéro WhatsApp. */
    private static boolean isPhone(String identifier) {
        return !identifier.contains("@");
    }

    /** L'écran de connexion propose le numéro WhatsApp seulement quand l'envoi du code est possible. */
    @Transactional(readOnly = true)
    public boolean whatsAppLoginCodeAvailable() {
        return kapsoProperties.isLoginCodeReady();
    }

    private Optional<User> accountForCode(String identifier) {
        return isPhone(identifier)
            ? memberAccountService.findByPhone(identifier, false)
            : userRepository.findByEmailIgnoreCase(identifier);
    }

    /** Connexion avec le code : usage unique, 5 essais au plus, puis il faut en redemander un. */
    @Transactional(noRollbackFor = AuthenticationFailedException.class)
    public AuthResponse verifyLoginCode(LoginCodeVerifyRequest request) {
        User user = accountForCode(request.value())
            .filter(AuthService::canUseLoginCode)
            .orElseThrow(() -> new AuthenticationFailedException(LOGIN_CODE_INVALID));
        if (user.getLoginCodeHash() == null || user.getLoginCodeExpiresAt() == null
            || user.getLoginCodeExpiresAt().isBefore(Instant.now())
            || user.getLoginCodeAttempts() >= LOGIN_CODE_MAX_ATTEMPTS) {
            throw new AuthenticationFailedException(LOGIN_CODE_INVALID);
        }
        String code = request.code().replaceAll("\\s", "");
        if (!passwordEncoder.matches(code, user.getLoginCodeHash())) {
            user.setLoginCodeAttempts(user.getLoginCodeAttempts() + 1);
            throw new AuthenticationFailedException(LOGIN_CODE_INVALID);
        }
        user.setLoginCodeHash(null);
        user.setLoginCodeExpiresAt(null);
        user.setLoginCodeAttempts(0);
        if (user.getStatus() == UserStatus.PENDING_INVITATION) {
            // Membre invité : le code reçu sur son email ou son WhatsApp vaut activation (il pourra choisir un mot de passe plus tard).
            user.setStatus(UserStatus.ACTIVE);
            user.setInvitationToken(null);
            user.setInvitationExpiresAt(null);
            auditLogService.record("USER", user.getId(), "ACTIVATE", "Compte de " + user.getFullName() + " activé par code");
        }
        user.setLastLoginAt(Instant.now());
        JwtService.IssuedToken issued = jwtService.issue(user);
        auditLogService.record("USER", user.getId(), "LOGIN", "Connexion par code de " + user.getFullName());
        return AuthResponse.of(issued, user);
    }

    private static boolean canUseLoginCode(User user) {
        return user.getStatus() == UserStatus.ACTIVE
            || (user.getStatus() == UserStatus.PENDING_INVITATION && user.getDonor() != null);
    }

    @Transactional(readOnly = true)
    public CurrentUserResponse me(Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new AuthenticationFailedException("Session invalide."));
        return CurrentUserResponse.from(user);
    }

    /** Déclenché par un super admin (MANAGE_USERS) depuis l'écran Administration → Utilisateurs. */
    public void adminResetPassword(Long userId) {
        User user = userRepository.findById(userId)
            .orElseThrow(() -> new EntityNotFoundException("Utilisateur introuvable : " + userId));

        if (user.getStatus() != UserStatus.ACTIVE) {
            throw new ConflictException(
                "Impossible de réinitialiser le mot de passe de " + user.getFullName()
                    + " : statut actuel " + user.getStatus() + ".");
        }

        issueResetToken(user);
        auditLogService.record("USER", user.getId(), "ADMIN_RESET_PASSWORD",
            "Réinitialisation de mot de passe déclenchée par un administrateur pour " + user.getFullName());
    }

    /** Génère et envoie un nouveau jeton de réinitialisation ; ne journalise pas elle-même
     *  (le libellé d'audit dépend du déclencheur : self-service ou admin, voir les deux appelants). */
    private void issueResetToken(User user) {
        user.setPasswordResetToken(UUID.randomUUID().toString());
        user.setPasswordResetTokenExpiresAt(Instant.now().plus(RESET_TOKEN_VALIDITY_MINUTES, ChronoUnit.MINUTES));
        emailService.sendPasswordResetEmail(user, user.getPasswordResetToken());
    }
}
