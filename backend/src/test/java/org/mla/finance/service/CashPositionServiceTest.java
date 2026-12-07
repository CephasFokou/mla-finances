package org.mla.finance.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.PaymentChannel;
import org.mla.finance.domain.PaymentTransaction;
import org.mla.finance.domain.PaymentTransactionStatus;
import org.mla.finance.domain.PayoutStatus;
import org.mla.finance.domain.Project;
import org.mla.finance.domain.ProjectStatus;
import org.mla.finance.domain.Withdrawal;
import org.mla.finance.domain.WithdrawalStatus;
import org.mla.finance.payment.pawapay.PawaPayProvider;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.PaymentChannelRepository;
import org.mla.finance.repository.PaymentTransactionRepository;
import org.mla.finance.repository.ProjectRepository;
import org.mla.finance.repository.WithdrawalRepository;
import org.mla.finance.web.dto.CashPositionResponse;
import org.mla.finance.web.dto.CashPositionResponse.EnvelopeType;
import org.mla.finance.web.dto.CashPositionResponse.Row;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Position des caisses : répartition en ligne / manuel, sorties en attente, collectes listées. */
@SpringBootTest
@ActiveProfiles("dev")
@Transactional
class CashPositionServiceTest {

    @Autowired CashPositionService service;
    @Autowired ProjectRepository projectRepository;
    @Autowired ContributionRepository contributionRepository;
    @Autowired PaymentTransactionRepository paymentTransactionRepository;
    @Autowired WithdrawalRepository withdrawalRepository;
    @Autowired PaymentChannelRepository channelRepository;
    @Autowired BalanceService balanceService;

    PaymentChannel cash;
    PaymentChannel momo;

    @BeforeEach
    void setUp() {
        cash = channelRepository.findByCode("CASH").orElseThrow();
        momo = channelRepository.findByCode("ORANGE_MONEY").orElseThrow();
    }

    private Project project(String name, ProjectStatus status, String opening) {
        return projectRepository.save(Project.builder().name(name).status(status).openingBalance(new BigDecimal(opening)).build());
    }

    private Contribution manual(Project p, String amount) {
        return contributionRepository.save(Contribution.builder().project(p).paymentChannel(cash)
            .amount(new BigDecimal(amount)).periodMonth(LocalDate.now().withDayOfMonth(1)).transactionDate(LocalDate.now()).build());
    }

    private Contribution online(Project p, String amount) {
        PaymentTransaction tx = paymentTransactionRepository.save(PaymentTransaction.builder().project(p).paymentChannel(momo)
            .amount(new BigDecimal(amount)).reference("MLA-T" + UUID.randomUUID().toString().substring(0, 8))
            .provider(PawaPayProvider.CODE).depositId(UUID.randomUUID().toString())
            .status(PaymentTransactionStatus.CONFIRMED).build());
        return contributionRepository.save(Contribution.builder().project(p).paymentChannel(momo).paymentTransaction(tx)
            .amount(new BigDecimal(amount)).periodMonth(LocalDate.now().withDayOfMonth(1)).transactionDate(LocalDate.now()).build());
    }

    private void out(Project p, String amount, WithdrawalStatus status, PayoutStatus payout) {
        withdrawalRepository.save(Withdrawal.builder().project(p).amount(new BigDecimal(amount)).reason("test")
            .status(status).payoutStatus(payout).requestedAt(Instant.now()).build());
    }

    private Optional<Row> rowOf(CashPositionResponse r, Project p) {
        return r.rows().stream().filter(x -> x.type() == EnvelopeType.PROJECT && x.id().equals(p.getId())).findFirst();
    }

    @Test
    void splitsEachEnvelopeBetweenOnlineAndManualMoney() {
        Project wedding = project("Mariage test caisses", ProjectStatus.ACTIVE, "1000");
        manual(wedding, "5000");
        online(wedding, "8000");
        out(wedding, "2000", WithdrawalStatus.PROCESSED, null);
        out(wedding, "3000", WithdrawalStatus.PROCESSED, PayoutStatus.COMPLETED);
        out(wedding, "500", WithdrawalStatus.PENDING, null);
        out(wedding, "700", WithdrawalStatus.REJECTED, null);

        Row row = rowOf(service.position(), wedding).orElseThrow();
        assertThat(row.online()).isEqualByComparingTo("5000");   // 8000 reçus en ligne − 3000 décaissés par Mobile Money
        assertThat(row.manual()).isEqualByComparingTo("4000");   // 1000 d'ouverture + 5000 espèces − 2000 sortis
        assertThat(row.balance()).isEqualByComparingTo("9000");
        assertThat(row.balance()).isEqualByComparingTo(balanceService.projectBalance(wedding.getId()).currentBalance());
        assertThat(row.pendingOut()).isEqualByComparingTo("500");
    }

    @Test
    void listsOpenCollectesAndClosedOnesThatStillHoldMoney() {
        Project open = project("Ouverte test caisses", ProjectStatus.ACTIVE, "0");
        Project closedWithMoney = project("Clôturée avec reste", ProjectStatus.COMPLETED, "17000");
        Project closedEmpty = project("Clôturée soldée", ProjectStatus.COMPLETED, "0");

        CashPositionResponse r = service.position();
        assertThat(rowOf(r, open)).isPresent();
        assertThat(rowOf(r, closedWithMoney)).isPresent();
        assertThat(rowOf(r, closedEmpty)).isEmpty();
        // La caisse principale vient en premier.
        assertThat(r.rows().get(0).mainFund()).isTrue();
        assertThat(r.totalBalance()).isEqualByComparingTo(r.totalOnline().add(r.totalManual()));
    }
}
