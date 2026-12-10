package org.mla.finance.service;

import org.mla.finance.domain.User;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.List;
import java.util.Map;

/**
 * Envoi des emails transactionnels (invitation, réinitialisation de mot de passe) via l'API
 * HTTPS de Resend — même fournisseur que celui déjà utilisé et validé dans le projet PÉNIEL de
 * Cephas, réutilisé ici tel quel plutôt que de rebrancher une nouvelle intégration (Brevo avait
 * été écarté faute d'être branché, voir claude/module-administration-spec.md).
 * <p>
 * Appel direct via {@link RestClient} (déjà fourni par spring-boot-starter-web) plutôt qu'un SDK
 * Resend dédié : cet environnement de développement cloud n'a pas accès à Maven Central (voir
 * phase1-analyse-excel-et-architecture-cible.md), donc la résolvabilité d'une toute nouvelle
 * dépendance ne peut pas y être vérifiée. L'API REST de Resend est simple (un seul endpoint HTTP),
 * ce qui rend cette approche largement suffisante.
 * <p>
 * Si RESEND_API_KEY n'est pas configurée (ex. environnement de démo sans clé), l'envoi est
 * silencieusement ignoré (avec un log d'avertissement) plutôt que de faire échouer la mutation
 * métier qui l'a déclenché (invitation, réinitialisation) : le jeton est de toute façon déjà
 * persisté en base, l'email n'est qu'un moyen de le transmettre.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final RestClient restClient;
    private final String apiKey;
    private final String from;
    private final String frontendBaseUrl;

    public EmailService(
        @Value("${app.email.resend-api-key:}") String apiKey,
        @Value("${app.email.from}") String from,
        @Value("${app.frontend-base-url}") String frontendBaseUrl
    ) {
        this.apiKey = apiKey;
        this.from = from;
        this.frontendBaseUrl = frontendBaseUrl;
        this.restClient = RestClient.builder().baseUrl("https://api.resend.com").build();
    }

    public void sendInvitationEmail(User user, String invitationToken) {
        String link = frontendBaseUrl + "/activate?token=" + invitationToken;
        send(
            user.getEmail(),
            "Invitation — MLA Finance",
            "<p>Bonjour " + user.getFullName() + ",</p>"
                + "<p>Vous êtes invité(e) à rejoindre l'espace de gestion financière MLA. "
                + "Activez votre compte et choisissez votre mot de passe :</p>"
                + "<p><a href=\"" + link + "\">" + link + "</a></p>"
                + "<p>Ce lien expire dans 7 jours.</p>"
        );
    }

    /** Invitation d'un membre à son espace : il y verra seulement son historique et son relevé. */
    public void sendMemberInvitationEmail(User user, String invitationToken) {
        String link = frontendBaseUrl + "/activate?token=" + invitationToken;
        String name = org.springframework.web.util.HtmlUtils.htmlEscape(user.getFullName());
        send(
            user.getEmail(),
            "Votre espace membre — MLA Finance",
            "<p>Bonjour " + name + ",</p>"
                + "<p>Le MLA vous ouvre un espace personnel : vous y verrez vos contributions mois par mois "
                + "et pourrez télécharger votre relevé. Choisissez votre mot de passe pour l'activer :</p>"
                + "<p><a href=\"" + link + "\">" + link + "</a></p>"
                + "<p>Ce lien expire dans 7 jours.</p>"
                + "<p>Sans mot de passe, c'est possible aussi : sur " + frontendBaseUrl + ", choisissez "
                + "« Code par email », saisissez cette adresse et entrez le code reçu.</p>"
        );
    }

    public void sendLoginCodeEmail(User user, String code, long validityMinutes) {
        String name = org.springframework.web.util.HtmlUtils.htmlEscape(user.getFullName());
        send(
            user.getEmail(),
            "Votre code de connexion : " + code + " — MLA Finance",
            "<p>Bonjour " + name + ",</p>"
                + "<p>Voici votre code pour vous connecter à MLA Finance :</p>"
                + "<p style=\"font-size:28px;font-weight:700;letter-spacing:6px\">" + code + "</p>"
                + "<p>Il est valable " + validityMinutes + " minutes et ne sert qu'une fois. "
                + "Si vous n'avez rien demandé, ignorez cet email : personne ne peut se connecter sans ce code.</p>"
        );
    }

    public void sendPasswordResetEmail(User user, String resetToken) {
        String link = frontendBaseUrl + "/reset-password?token=" + resetToken;
        send(
            user.getEmail(),
            "Réinitialisation de votre mot de passe — MLA Finance",
            "<p>Bonjour " + user.getFullName() + ",</p>"
                + "<p>Une réinitialisation de mot de passe a été demandée pour votre compte. "
                + "Choisissez un nouveau mot de passe :</p>"
                + "<p><a href=\"" + link + "\">" + link + "</a></p>"
                + "<p>Ce lien expire dans 1 heure. Si vous n'êtes pas à l'origine de cette demande, "
                + "ignorez cet email : votre mot de passe actuel reste valide.</p>"
        );
    }

    private void send(String to, String subject, String html) {
        sendHtml(to, subject, html, null);
    }

    /** Résultat d'un envoi : identifiant Resend si l'email est parti, sinon la raison de l'échec. */
    public record SendResult(boolean sent, String messageId, String error) {
        static SendResult failed(String error) {
            return new SendResult(false, null, error);
        }
    }

    /**
     * Envoi générique (relances) : ne lève jamais d'exception, l'échec est renvoyé pour être tracé. {@code text}
     * (facultatif) est la version texte brut, utile aux messageries qui n'affichent pas le HTML.
     */
    public SendResult sendHtml(String to, String subject, String html, String text) {
        if (apiKey == null || apiKey.isBlank()) {
            log.warn("app.email.resend-api-key non configurée — email non envoyé (sujet={})", subject);
            return SendResult.failed("Envoi d'email non configuré (RESEND_API_KEY absente).");
        }
        Map<String, Object> body = new java.util.HashMap<>(Map.of(
            "from", from,
            "to", List.of(to),
            "subject", subject,
            "html", html
        ));
        if (text != null) {
            body.put("text", text);
        }
        try {
            Map<?, ?> response = restClient.post()
                .uri("/emails")
                .contentType(MediaType.APPLICATION_JSON)
                .header("Authorization", "Bearer " + apiKey)
                .body(body)
                .retrieve()
                .body(Map.class);
            Object id = response == null ? null : response.get("id");
            return new SendResult(true, id == null ? null : id.toString(), null);
        } catch (RestClientException e) {
            log.error("Échec d'envoi d'email via Resend (sujet={})", subject, e);
            return SendResult.failed("Échec Resend : " + abbreviate(e.getMessage()));
        }
    }

    private static String abbreviate(String message) {
        if (message == null) {
            return "erreur inconnue";
        }
        return message.length() > 200 ? message.substring(0, 200) + "…" : message;
    }
}
