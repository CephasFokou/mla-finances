package org.mla.finance.service;

import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MonthlyContributionSettings;
import org.mla.finance.domain.MovementNature;
import org.mla.finance.domain.User;
import org.mla.finance.exception.ForbiddenActionException;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.MonthlyContributionSettingsRepository;
import org.mla.finance.web.dto.MyHistoryResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.TreeSet;

/**
 * Espace membre : l'historique du membre connecté, et lui seul. L'identité vient du compte (lien users.donor_id),
 * jamais d'un paramètre de la requête : un membre ne peut pas demander l'historique d'un autre.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MyHistoryService {

    static final ZoneId DOUALA = ZoneId.of("Africa/Douala");

    private final CurrentUserProvider currentUserProvider;
    private final ContributionRepository contributionRepository;
    private final MonthlyContributionSettingsRepository monthlySettingsRepository;

    public MyHistoryResponse history(Integer yearParam) {
        Donor donor = currentDonor();
        LocalDate today = LocalDate.now(DOUALA);
        int year = yearParam != null ? yearParam : today.getYear();
        List<Contribution> all = contributionRepository.findByDonorIdOrderByTransactionDateDescIdDesc(donor.getId());

        TreeSet<Integer> years = new TreeSet<>();
        years.add(today.getYear());
        all.forEach(c -> years.add(yearOf(c)));

        BigDecimal[] byMonth = new BigDecimal[12];
        java.util.Arrays.fill(byMonth, BigDecimal.ZERO);
        List<MyHistoryResponse.Entry> entries = new ArrayList<>();
        BigDecimal monthlyTotal = BigDecimal.ZERO;
        BigDecimal otherTotal = BigDecimal.ZERO;
        for (Contribution c : all) {
            if (yearOf(c) != year) {
                continue;
            }
            boolean monthly = c.getNature() == MovementNature.MONTHLY_CONTRIBUTION && c.getPeriodMonth() != null;
            if (monthly) {
                int i = c.getPeriodMonth().getMonthValue() - 1;
                byMonth[i] = byMonth[i].add(c.getAmount());
                monthlyTotal = monthlyTotal.add(c.getAmount());
            } else {
                otherTotal = otherTotal.add(c.getAmount());
            }
            entries.add(new MyHistoryResponse.Entry(c.getId(), c.getTransactionDate(), c.getNature().label(), envelope(c),
                monthly ? YearMonth.from(c.getPeriodMonth()).toString() : null, c.getAmount(),
                c.getPaymentChannel() != null ? c.getPaymentChannel().getLabel() : null));
        }

        YearMonth current = YearMonth.from(today);
        List<MyHistoryResponse.Month> months = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            YearMonth ym = YearMonth.of(year, i + 1);
            String status = byMonth[i].signum() > 0 ? "PAID" : ym.isAfter(current) ? "FUTURE" : "UNPAID";
            months.add(new MyHistoryResponse.Month(ym.toString(), byMonth[i], status));
        }
        MonthlyContributionSettings settings = monthlySettingsRepository.findById(MonthlyContributionSettings.SINGLETON_ID)
            .orElseGet(MonthlyContributionSettings::new);
        return new MyHistoryResponse(donor.getLabel(), donor.getMemberRole(), year, List.copyOf(years.descendingSet()),
            donor.getMemberRole() != null ? settings.suggestedAmount(donor.getMemberRole()) : null,
            months, entries, monthlyTotal, otherTotal, monthlyTotal.add(otherTotal));
    }

    Donor currentDonor() {
        User user = currentUserProvider.current()
            .orElseThrow(() -> new ForbiddenActionException("Connexion requise."));
        if (user.getDonor() == null) {
            throw new ForbiddenActionException("Ce compte n'est lié à aucune fiche de membre.");
        }
        return user.getDonor();
    }

    /** Année d'une écriture : le mois payé pour une contribution mensuelle, sinon la date de l'opération. */
    private static int yearOf(Contribution c) {
        if (c.getNature() == MovementNature.MONTHLY_CONTRIBUTION && c.getPeriodMonth() != null) {
            return c.getPeriodMonth().getYear();
        }
        return c.getTransactionDate() != null ? c.getTransactionDate().getYear() : c.getCreatedAt().atZone(DOUALA).getYear();
    }

    private static String envelope(Contribution c) {
        if (c.getProject() != null) {
            return c.getProject().getName();
        }
        return c.getCategory() != null ? c.getCategory().getName() : null;
    }
}
