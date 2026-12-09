package org.mla.finance.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.Role;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.exception.BusinessRuleViolationException;
import org.mla.finance.exception.ConflictException;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.RoleRepository;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.web.dto.MemberResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/**
 * Comptes membre : un membre du MLA reçoit un compte du back-office lié à sa fiche, avec le seul rôle MEMBRE
 * (permission VIEW_OWN_HISTORY). Il choisit son mot de passe via le lien d'invitation envoyé à l'email de sa fiche,
 * puis ne voit que son historique et son relevé.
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
        Role memberRole = roleRepository.findByName(MEMBER_ROLE)
            .orElseThrow(() -> new IllegalStateException("Rôle MEMBRE introuvable (migration 0023)."));

        User user = User.builder()
            .email(email)
            .fullName(donor.getFullName() != null ? donor.getFullName() : donor.getLabel())
            .status(UserStatus.PENDING_INVITATION)
            .invitationToken(UUID.randomUUID().toString())
            .invitationExpiresAt(Instant.now().plus(INVITATION_VALIDITY_DAYS, ChronoUnit.DAYS))
            .donor(donor)
            .roles(new HashSet<>(Set.of(memberRole)))
            .build();
        User saved = userRepository.save(user);
        emailService.sendMemberInvitationEmail(saved, saved.getInvitationToken());
        auditLogService.record("USER", saved.getId(), "INVITE_MEMBER",
            "Compte membre créé pour « " + donor.getLabel() + " », invitation envoyée");
        return MemberResponse.from(donor, saved.getStatus());
    }
}
