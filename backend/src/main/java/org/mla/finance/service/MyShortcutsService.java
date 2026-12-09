package org.mla.finance.service;

import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MonthlyContributionSettings;
import org.mla.finance.domain.MovementNature;
import org.mla.finance.domain.ProjectStatus;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.web.dto.LedgerReports;
import org.mla.finance.web.dto.MyShortcutsResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Espace membre : raccourcis vers le site public de don (sa contribution mensuelle libre, contribuer pour un autre membre,
 * participer à une collecte en cours). Les liens ne portent que l'identifiant public du membre et des mois : le site
 * public affiche déjà la liste des membres, rien de plus n'est révélé.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MyShortcutsService {

    private final MyHistoryService historyService;
    private final MonthlyContributionService monthlyContributionService;
    private final ContributionRepository contributionRepository;
    private final LedgerReportsService ledgerReportsService;

    @Value("${app.reminders.public-site-url}")
    private String publicSiteUrl;

    public MyShortcutsResponse shortcuts() {
        Donor donor = historyService.currentDonor();
        String site = publicSiteUrl.endsWith("/") ? publicSiteUrl.substring(0, publicSiteUrl.length() - 1) : publicSiteUrl;

        MonthlyContributionSettings settings = monthlyContributionService.settings();
        boolean monthlyOpen = settings.isEnabled();
        YearMonth current = YearMonth.now(MonthlyContributionService.ZONE);
        Set<YearMonth> paid = new HashSet<>();
        for (Contribution c : contributionRepository.findByDonorIdOrderByTransactionDateDescIdDesc(donor.getId())) {
            if (c.getNature() == MovementNature.MONTHLY_CONTRIBUTION && c.getPeriodMonth() != null && c.getAmount().signum() > 0) {
                paid.add(YearMonth.from(c.getPeriodMonth()));
            }
        }
        List<YearMonth> allowed = monthlyContributionService.allowedMonths();
        List<YearMonth> overdue = allowed.stream().filter(m -> !m.isAfter(current) && !paid.contains(m)).toList();
        // Rien en retard : on propose le prochain mois non payé (paiement d'avance).
        List<YearMonth> toPay = !overdue.isEmpty() ? overdue
            : allowed.stream().filter(m -> m.isAfter(current) && !paid.contains(m)).limit(1).toList();

        boolean listed = monthlyOpen && MonthlyContributionService.isPayingMember(donor);
        String payMine = null;
        if (listed) {
            payMine = site + "/?contribuer=" + donor.getId()
                + (toPay.isEmpty() ? "" : "&mois=" + String.join(",", toPay.stream().map(YearMonth::toString).toList()));
        }

        List<MyShortcutsResponse.Collection> collections = ledgerReportsService.collections().stream()
            .filter(r -> r.status() == ProjectStatus.ACTIVE)
            .sorted(Comparator.comparing(LedgerReports.CollectionRow::lastMovementDate,
                Comparator.nullsLast(Comparator.<LocalDate>reverseOrder())))
            .map(r -> new MyShortcutsResponse.Collection(r.project().id(), r.project().name(), r.collected(),
                r.contributionsCount(), site + "/?collecte=" + r.project().id()))
            .toList();

        return new MyShortcutsResponse(
            site + "/",
            payMine,
            listed ? toPay.stream().map(YearMonth::toString).toList() : List.of(),
            overdue.size(),
            donor.getMemberRole() != null ? settings.suggestedAmount(donor.getMemberRole()) : null,
            monthlyOpen ? site + "/?contribuer" : null,
            collections);
    }
}
