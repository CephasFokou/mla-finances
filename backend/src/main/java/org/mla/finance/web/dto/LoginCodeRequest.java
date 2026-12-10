package org.mla.finance.web.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

/**
 * Demande d'un code de connexion à 6 chiffres : {@code identifier} est un email (code par email) ou un numéro
 * WhatsApp (code par WhatsApp). {@code email} reste accepté pour les anciens écrans.
 */
public record LoginCodeRequest(
    @Size(max = 180) String identifier,
    @Size(max = 180) String email
) {
    public String value() {
        String v = identifier != null && !identifier.isBlank() ? identifier : email;
        return v == null ? "" : v.trim();
    }

    @JsonIgnore
    @AssertTrue
    public boolean isFilled() {
        return !value().isEmpty();
    }
}
