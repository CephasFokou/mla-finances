package org.mla.finance.repository;

import org.mla.finance.domain.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);

    /** Compte membre lié à une fiche (au plus un). */
    Optional<User> findByDonorId(Long donorId);

    /** Tous les comptes membre (pour afficher leur statut dans la liste des membres). */
    java.util.List<User> findByDonorIsNotNull();

    /** RG-18 : la connexion ne doit pas être sensible à la casse de l'email saisi. */
    Optional<User> findByEmailIgnoreCase(String email);

    Optional<User> findByInvitationToken(String invitationToken);

    Optional<User> findByPasswordResetToken(String passwordResetToken);
}
