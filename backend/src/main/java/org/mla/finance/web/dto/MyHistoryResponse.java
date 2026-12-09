package org.mla.finance.web.dto;

import org.mla.finance.domain.MemberRole;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Espace membre : l'année d'un membre. {@code months} : ses contributions mensuelles, mois par mois (mois payé, même
 * si l'argent est arrivé plus tard). {@code entries} : toutes ses écritures de l'année (contributions, dons aux
 * collectes, corrections).
 */
public record MyHistoryResponse(
    String name,
    MemberRole memberRole,
    int year,
    List<Integer> years,
    BigDecimal suggestedMonthly,
    List<Month> months,
    List<Entry> entries,
    BigDecimal monthlyTotal,
    BigDecimal otherTotal,
    BigDecimal total
) {
    /** {@code status} : PAID, UNPAID (mois écoulé ou en cours sans versement) ou FUTURE. */
    public record Month(String month, BigDecimal amount, String status) {
    }

    public record Entry(Long id, LocalDate date, String nature, String envelope, String periodMonth, BigDecimal amount,
                        String channel) {
    }
}
