package org.mla.finance.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.Role;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.exception.BusinessRuleViolationException;
import org.mla.finance.exception.ConflictException;
import org.mla.finance.reminder.whatsapp.WhatsAppChannel;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.RoleRepository;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.web.dto.MemberResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Comptes membre : un membre du MLA a un compte du back-office lié à sa fiche, avec le seul rôle MEMBRE
 * (permission VIEW_OWN_HISTORY), et ne voit que son historique et son relevé.
 * <ul>
 *   <li>Par défaut : tout membre actif dont la fiche porte un email peut se connecter avec un code reçu à cet email ;
 *   son compte est ouvert à sa première demande de code ({@link #openOnFirstCode}), sans rien envoyer d'autre.</li>
 *   <li>Sur invitation : un administrateur peut aussi lui envoyer un email d'invitation ({@link #create}).</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional
public class MemberAccountService {

    public static final String MEMBER_ROLE = "MEMBRE";
    private static final long INVITATION_VALIDITY_DAYS = 7;

    private final DonorRepository donorRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final EmailService emailService;
    private final AuditLogService auditLogService;

    public MemberResponse create(Long donorId) {
        Donor donor = donorRepository.findById(donorId)
            .orElseThrow(() -> new EntityNotFoundException("Personne introuvable : " + donorId));
        if (!donor.isMember()) {
            throw new BusinessRuleViolationException("NOT_A_MEMBER",
                "Seul un membre du MLA (responsable ou membre) peut avoir un compte.");
        }
        if (userRepository.findByDonorId(donorId).isPresent()) {
            throw new ConflictException(donor.getLabel() + " a déjà un compte.");
        }
        String email = donor.getEmail() == null ? null : donor.getEmail().trim();
        if (email == null || email.isEmpty()) {
            throw new BusinessRuleViolationException("NO_EMAIL",
                "Ajoutez d'abord une adresse email sur la fiche de " + donor.getLabel() + " : l'invitation part par email.");
        }
        if (userRepository.findByEmailIgnoreCase(email).isPresent()) {
            throw new ConflictException("L'adresse " + email + " est déjà celle d'un compte du back-office.");
        }
        User user = newMemberAccount(donor, email);
        user.setInvitationToken(UUID.randomUUID().toString());
        user.setInvitationExpiresAt(Instant.now().plus(INVITATION_VALIDITY_DAYS, ChronoUnit.DAYS));
        User saved = userRepository.save(user);
        emailService.sendMemberInvitationEmail(saved, saved.getInvitationToken());
        auditLogService.record("USER", saved.getId(), "INVITE_MEMBER",
            "Compte membre créé pour « " + donor.getLabel() + " », invitation envoyée");
        return MemberResponse.from(donor, saved.getStatus());
    }

    /**
     * Connexion par code d'une adresse qui n'a pas encore de compte : si elle est celle d'une seule fiche de membre
     * actif (et que cette fiche n'a pas déjà de compte), on ouvre son compte membre, en attente jusqu'au bon code.
     * Rien n'est envoyé ici : seul le code part, à la demande du membre.
     */
    public Optional<User> openOnFirstCode(String email) {
        List<Donor> files = donorRepository.findAllByEmailIgnoreCase(email);
        if (files.size() != 1) {
            return Optional.empty();
        }
        Donor donor = files.get(0);
        if (!donor.isMember() || donor.getMemberStatus() != MemberStatus.ACTIVE
            || userRepository.findByDonorId(donor.getId()).isPresent()) {
            return Optional.empty();
        }
        User saved = userRepository.save(newMemberAccount(donor, donor.getEmail().trim()));
        auditLogService.record("USER", saved.getId(), "OPEN_MEMBER_ACCOUNT",
            "Compte membre de « " + donor.getLabel() + " » ouvert à sa première demande de code");
        return Optional.of(saved);
    }

    /**
     * Compte d'un membre actif retrouvé par son numéro WhatsApp (connexion par code WhatsApp). Le numéro doit désigner
     * une seule fiche ; si le membre n'a pas encore de compte et que {@code open} est vrai, il est ouvert comme pour
     * l'email (la fiche doit donc avoir un email, propre à elle).
     */
    public Optional<User> findByPhone(String phone, boolean open) {
        if (WhatsAppChannel.normalize(phone) == null) {
            return Optional.empty();
        }
        List<Donor> files = donorRepository.findByMemberRoleIsNotNullAndMemberStatus(MemberStatus.ACTIVE).stream()
            .filter(d -> d.getPhone() != null && WhatsAppChannel.sameNumber(d.getPhone(), phone))
            .toList();
        if (files.size() != 1) {
            return Optional.empty();
        }
        Donor donor = files.get(0);
        Optional<User> account = userRepository.findByDonorId(donor.getId());
        if (account.isPresent() || !open || donor.getEmail() == null || donor.getEmail().isBlank()) {
            return account;
        }
        return openOnFirstCode(donor.getEmail().trim())
            .filter(u -> u.getDonor() != null && u.getDonor().getId().equals(donor.getId()));
    }

    private User newMemberAccount(Donor donor, String email) {
        Role memberRole = roleRepository.findByName(MEMBER_ROLE)
            .orElseThrow(() -> new IllegalStateException("Rôle MEMBRE introuvable (migration 0023)."));
        return User.builder()
            .email(email)
            .fullName(donor.getFullName() != null ? donor.getFullName() : donor.getLabel())
            .status(UserStatus.PENDING_INVITATION)
            .donor(donor)
            .roles(new HashSet<>(Set.of(memberRole)))
            .build();
    }
}
