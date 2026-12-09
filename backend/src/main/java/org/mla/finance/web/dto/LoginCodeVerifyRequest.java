package org.mla.finance.web.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

/** Connexion avec le code reçu par email. */
public record LoginCodeVerifyRequest(
    @NotBlank @Email String email,
    @NotBlank @Pattern(regexp = "\\s*\\d{3}\\s?\\d{3}\\s*") String code
) {
}
