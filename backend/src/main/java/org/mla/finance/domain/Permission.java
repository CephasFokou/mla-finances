package org.mla.finance.domain;

/**
 * Permissions clés du back-office (cf. Document Technique, matrice rôles × permissions
 * maquettée dans l'écran Administration → Rôles & permissions).
 */
public enum Permission {
    VIEW_DASHBOARD,
    MANAGE_CONTRIBUTIONS,
    MANAGE_PROJECTS,
    MANAGE_WITHDRAWALS,
    VALIDATE_WITHDRAWALS,
    MANAGE_USERS,
    MANAGE_MEDIA,
    VIEW_AUDIT_LOG,
    /** Relancer les membres pour leur contribution (module Relances). */
    SEND_REMINDERS,
    /**
     * Compte membre : voir SON historique et télécharger SON relevé (/api/v1/me/**), rien d'autre. Ce n'est pas une
     * permission « d'équipe » : elle n'ouvre aucune autre route (voir SecurityConfig).
     */
    VIEW_OWN_HISTORY;

    /** Permissions de l'équipe du MLA : il en faut au moins une pour toute route hors /api/v1/me/**. */
    public static String[] staffAuthorities() {
        return java.util.Arrays.stream(values()).filter(p -> p != VIEW_OWN_HISTORY).map(Enum::name).toArray(String[]::new);
    }
}
