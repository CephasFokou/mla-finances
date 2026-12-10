package org.mla.finance.web.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

/** Demande d'un code de connexion à 6 chiffres, envoyé par email. */
public record LoginCodeRequest(
    @NotBlank @Email String email
) {
}
