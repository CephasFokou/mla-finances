package org.mla.finance.service;

import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.DonationCategory;
import org.mla.finance.domain.PaymentTransaction;
import org.mla.finance.domain.PayoutStatus;
import org.mla.finance.domain.Project;
import org.mla.finance.domain.ProjectStatus;
import org.mla.finance.domain.Withdrawal;
import org.mla.finance.domain.WithdrawalStatus;
import org.mla.finance.payment.pawapay.PawaPayProvider;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.DonationCategoryRepository;
import org.mla.finance.repository.MobileMoneyFeeRepository;
import org.mla.finance.repository.ProjectRepository;
import org.mla.finance.repository.WithdrawalRepository;
import org.mla.finance.web.dto.CashPositionResponse;
import org.mla.finance.web.dto.CashPositionResponse.EnvelopeType;
import org.mla.finance.web.dto.CashPositionResponse.Row;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Position des caisses (voir CashPositionResponse). Calcul en mémoire, comme les autres rapports
 * (volumes faibles) : toutes les contributions et sorties décaissées, réparties par enveloppe et par
 * circuit.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CashPositionService {

    private final ContributionRepository contributionRepository;
    private final WithdrawalRepository withdrawalRepository;
    private final MobileMoneyFeeRepository feeRepository;
    private final ProjectRepository projectRepository;
    private final DonationCategoryRepository categoryRepository;

    private record Key(EnvelopeType type, Long id) {
    }

    private static final class Sums {
        BigDecimal online = BigDecimal.ZERO;
        BigDecimal manual = BigDecimal.ZERO;
        BigDecimal pendingOut = BigDecimal.ZERO;
    }

    public CashPositionResponse position() {
        Map<Key, Sums> sums = new HashMap<>();

        for (Contribution c : contributionRepository.findAllForReports()) {
            Sums s = sums.computeIfAbsent(key(c.getProject(), c.getCategory()), k -> new Sums());
            if (paidOnline(c)) {
                s.online = s.online.add(c.getAmount());
            } else {
                s.manual = s.manual.add(c.getAmount());
            }
        }

        Set<Long> feeWithdrawals = feeRepository.findAll().stream()
            .map(f -> f.getWithdrawal() != null ? f.getWithdrawal().getId() : null)
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
        for (Withdrawal w : withdrawalRepository.findAllForReports()) {
            Sums s = sums.computeIfAbsent(key(w.getProject(), w.getCategory()), k -> new Sums());
            if (w.getStatus() == WithdrawalStatus.PROCESSED) {
                boolean online = w.getPayoutStatus() == PayoutStatus.COMPLETED || feeWithdrawals.contains(w.getId());
                if (online) {
                    s.online = s.online.subtract(w.getAmount());
                } else {
                    s.manual = s.manual.subtract(w.getAmount());
                }
            } else if (w.getStatus() == WithdrawalStatus.PENDING || w.getStatus() == WithdrawalStatus.APPROVED) {
                s.pendingOut = s.pendingOut.add(w.getAmount());
            }
        }

        List<Row> rows = new ArrayList<>();
        categoryRepository.findAllByOrderByNameAsc().stream()
            .sorted(Comparator.comparing((DonationCategory c) -> !c.isMainFund()))
            .forEach(c -> {
                Sums s = sums.getOrDefault(new Key(EnvelopeType.CATEGORY, c.getId()), new Sums());
                if (c.isActive() || s.online.add(s.manual).signum() != 0) {
                    rows.add(row(EnvelopeType.CATEGORY, c.getId(), c.getName(), c.isActive() ? "ACTIVE" : "INACTIVE",
                        c.isMainFund(), BigDecimal.ZERO, s));
                }
            });
        projectRepository.findAll().stream()
            .sorted(Comparator.comparing((Project p) -> p.getStatus() != ProjectStatus.ACTIVE)
                .thenComparing(Project::getName, String.CASE_INSENSITIVE_ORDER))
            .forEach(p -> {
                Sums s = sums.getOrDefault(new Key(EnvelopeType.PROJECT, p.getId()), new Sums());
                Row r = row(EnvelopeType.PROJECT, p.getId(), p.getName(), p.getStatus().name(), false,
                    p.getOpeningBalance(), s);
                // Collectes en cours, et les autres seulement s'il y reste de l'argent ou une sortie en attente.
                if (p.getStatus() == ProjectStatus.ACTIVE || r.balance().signum() != 0 || r.pendingOut().signum() != 0) {
                    rows.add(r);
                }
            });

        BigDecimal online = rows.stream().map(Row::online).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal manual = rows.stream().map(Row::manual).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal pending = rows.stream().map(Row::pendingOut).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new CashPositionResponse(rows, online, manual, online.add(manual), pending, Instant.now());
    }

    private static Row row(EnvelopeType type, Long id, String name, String status, boolean mainFund,
                           BigDecimal opening, Sums s) {
        BigDecimal manual = s.manual.add(opening == null ? BigDecimal.ZERO : opening);
        return new Row(type, id, name, status, mainFund, s.online, manual, s.online.add(manual), s.pendingOut);
    }

    private static Key key(Project project, DonationCategory category) {
        return project != null ? new Key(EnvelopeType.PROJECT, project.getId()) : new Key(EnvelopeType.CATEGORY, category.getId());
    }

    /** Payé en ligne : don confirmé par PawaPay ; l'annulation d'un tel don suit le même circuit. */
    private static boolean paidOnline(Contribution c) {
        PaymentTransaction tx = c.getPaymentTransaction();
        if (tx == null && c.getAdjustsContribution() != null) {
            tx = c.getAdjustsContribution().getPaymentTransaction();
        }
        return tx != null && PawaPayProvider.CODE.equals(tx.getProvider()) && tx.getDepositId() != null;
    }
}
