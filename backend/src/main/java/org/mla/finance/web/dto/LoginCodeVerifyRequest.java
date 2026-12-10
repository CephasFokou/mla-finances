package org.mla.finance.web.dto;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** Connexion avec le code reçu (par email ou par WhatsApp) ; même identifiant que pour la demande. */
public record LoginCodeVerifyRequest(
    @Size(max = 180) String identifier,
    @Size(max = 180) String email,
    @NotBlank @Pattern(regexp = "\\s*\\d{3}\\s?\\d{3}\\s*") String code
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
