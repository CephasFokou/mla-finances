package org.mla.finance.service;

import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Permission;
import org.mla.finance.domain.Role;
import org.mla.finance.exception.BusinessRuleViolationException;
import org.mla.finance.repository.RoleRepository;
import org.mla.finance.web.dto.RolePermissionsUpdateRequest;
import org.mla.finance.web.dto.RoleResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Les 4 rôles métier (SUPER_ADMIN, TRESORIER, OPERATEUR, AUDITEUR) sont fixes, seedés par
 * Liquibase (0002-seed-reference-data.xml) — créer ou supprimer un rôle n'est pas exposé ici (hors
 * périmètre, voir claude/module-administration-spec.md). Seule la matrice de permissions de
 * chaque rôle est modifiable, depuis l'écran Administration → Rôles & permissions.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class RoleService {

    private final RoleRepository roleRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<RoleResponse> list() {
        return roleRepository.findAll().stream().map(RoleResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public RoleResponse get(Long id) {
        return RoleResponse.from(find(id));
    }

    public RoleResponse updatePermissions(Long id, RolePermissionsUpdateRequest request) {
        Role role = find(id);
        // « Mon historique » n'a de sens que pour un compte lié à une fiche : il reste propre au rôle Membre,
        // et le rôle Membre ne reçoit jamais de permission d'équipe.
        if (MemberAccountService.MEMBER_ROLE.equals(role.getName())) {
            throw new BusinessRuleViolationException("MEMBER_ROLE_FIXED",
                "Le rôle Membre donne seulement accès à son propre historique : il ne se modifie pas.");
        }
        if (request.permissions().contains(Permission.VIEW_OWN_HISTORY)) {
            throw new BusinessRuleViolationException("OWN_HISTORY_IS_FOR_MEMBERS",
                "L'historique personnel vient de la fiche du membre : il ne s'ajoute pas à un rôle d'équipe.");
        }
        role.getPermissions().clear();
        role.getPermissions().addAll(request.permissions());
        auditLogService.record("ROLE", id, "UPDATE_PERMISSIONS",
            "Permissions du rôle '" + role.getName() + "' mises à jour (" + request.permissions().size() + " permission(s))");
        return RoleResponse.from(role);
    }

    Role find(Long id) {
        return roleRepository.findById(id)
            .orElseThrow(() -> new EntityNotFoundException("Rôle introuvable : " + id));
    }
}
