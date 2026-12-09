package org.mla.finance.web.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * Espace membre : liens tout prêts vers le site public de don.
 *
 * @param siteUrl          page d'accueil du site de don
 * @param payMineUrl       contribution mensuelle au nom du membre, mois à payer déjà cochés (null si le parcours
 *                         mensuel est désactivé ou si le membre n'y figure pas)
 * @param payMineMonths    mois présélectionnés dans {@code payMineUrl} (« YYYY-MM »)
 * @param overdueCount     nombre de mois écoulés (ou en cours) sans versement, cette année
 * @param payForOtherUrl   contribution mensuelle sans membre choisi, pour payer pour quelqu'un d'autre
 * @param openCollections  collectes en cours, avec le lien pour y participer
 */
public record MyShortcutsResponse(
    String siteUrl,
    String payMineUrl,
    List<String> payMineMonths,
    int overdueCount,
    BigDecimal suggestedMonthly,
    String payForOtherUrl,
    List<Collection> openCollections
) {
    public record Collection(Long id, String name, BigDecimal collected, long contributionsCount, String contributeUrl) {
    }
}
