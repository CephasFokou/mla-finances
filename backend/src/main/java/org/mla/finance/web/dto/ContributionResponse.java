package org.mla.finance.web.dto;

import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.ContributionOrigin;
import org.mla.finance.domain.MovementNature;
import org.mla.finance.domain.MovementType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** Contrat JSON normatif (docs/module-contributions-spec.md §7) : objets imbriqués, null si non applicable. */
public record ContributionResponse(
    Long id,
    ProjectRef project,
    CategoryRef category,
    DonorRef donor,
    PaymentChannelRef paymentChannel,
    BigDecimal amount,
    LocalDate periodMonth,
    LocalDate transactionDate,
    MovementType movementType,
    MovementNature nature,
    ActivityRef activity,
    String remark,
    String transferGroup,
    boolean anonymous,
    String reference,
    String notes,
    Long adjustsContributionId,
    ContributionOrigin origin,
    Instant createdAt
) {
    public static ContributionResponse from(Contribution c) {
        return new ContributionResponse(
            c.getId(),
            ProjectRef.from(c.getProject()),
            CategoryRef.from(c.getCategory()),
            DonorRef.from(c.getDonor()),
            PaymentChannelRef.from(c.getPaymentChannel()),
            c.getAmount(),
            c.getPeriodMonth(),
            c.getTransactionDate(),
            c.getMovementType(),
            c.getNature(),
            ActivityRef.from(c.getActivity()),
            c.getRemark(),
            c.getTransferGroup(),
            c.isAnonymous(),
            c.getReference(),
            c.getNotes(),
            c.getAdjustsContribution() != null ? c.getAdjustsContribution().getId() : null,
            ContributionOrigin.of(c),
            c.getCreatedAt()
        );
    }
}
