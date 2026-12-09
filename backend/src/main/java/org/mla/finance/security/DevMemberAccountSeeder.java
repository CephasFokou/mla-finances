package org.mla.finance.security;

import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.RoleRepository;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.service.MemberAccountService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.Set;

/**
 * Compte membre de développement, pour essayer l'espace membre en local sans passer par l'email d'invitation :
 * lié à la fiche de test « Awa (test) » (créée par DevReminderSeeder), identifiants awa@example.test / membre1234.
 * Mêmes garde-fous que {@link DevAdminSeeder} : profil dev seulement, jamais en mode migration seule.
 */
@Component
@Profile("dev")
@ConditionalOnProperty(name = "app.migrate-only", havingValue = "false", matchIfMissing = true)
@Order(30)
@RequiredArgsConstructor
public class DevMemberAccountSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevMemberAccountSeeder.class);
    private static final String EMAIL = "awa@example.test";
    private static final String PASSWORD = "membre1234";

    private final DonorRepository donorRepository;
    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        Donor awa = donorRepository.findByDisplayNameIgnoreCase("Awa (test)").orElse(null);
        if (awa == null || userRepository.findByEmailIgnoreCase(EMAIL).isPresent()
            || userRepository.findByDonorId(awa.getId()).isPresent()) {
            return;
        }
        roleRepository.findByName(MemberAccountService.MEMBER_ROLE).ifPresent(role -> {
            userRepository.save(User.builder()
                .email(EMAIL)
                .fullName(awa.getFullName())
                .status(UserStatus.ACTIVE)
                .passwordHash(passwordEncoder.encode(PASSWORD))
                .donor(awa)
                .roles(new HashSet<>(Set.of(role)))
                .build());
            log.info("Compte membre de développement créé — email: {} / mot de passe: {}", EMAIL, PASSWORD);
        });
    }
}
