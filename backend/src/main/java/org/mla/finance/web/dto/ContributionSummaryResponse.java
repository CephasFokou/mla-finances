package org.mla.finance.web.dto;

import java.math.BigDecimal;

/** Totaux des entrées qui répondent au filtre de la liste, séparés entre en ligne et en direct. */
public record ContributionSummaryResponse(
    long count,
    BigDecimal total,
    long onlineCount,
    BigDecimal onlineTotal,
    long directCount,
    BigDecimal directTotal
) {
}
