package org.mla.finance.web.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * « Combien y a-t-il dans les caisses ? » (tableau de bord) : pour chaque enveloppe suivie (caisses,
 * collectes en cours, collectes clôturées qui ont encore de l'argent), le solde actuel réparti entre
 * l'argent passé par le circuit en ligne (Mobile Money via PawaPay / wallet-ledger) et le circuit
 * manuel (espèces, dépôts saisis à la main, solde d'ouverture).
 *
 * online = dons confirmés en ligne − décaissements Mobile Money reçus − frais Mobile Money (même règle
 * que le contrôle d'écart MobileMoneyControlService) ; manual = tout le reste ; balance = online + manual
 * (= solde réel de BalanceService). pendingOut = sorties demandées ou validées, pas encore faites.
 */
public record CashPositionResponse(List<Row> rows, BigDecimal totalOnline, BigDecimal totalManual,
                                   BigDecimal totalBalance, BigDecimal totalPendingOut, Instant generatedAt) {

    public enum EnvelopeType { CATEGORY, PROJECT }

    public record Row(EnvelopeType type, Long id, String name, String status, boolean mainFund,
                      BigDecimal online, BigDecimal manual, BigDecimal balance, BigDecimal pendingOut) {
    }
}
