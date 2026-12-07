package org.mla.finance.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.ContributionOrigin;
import org.mla.finance.domain.PaymentChannel;
import org.mla.finance.domain.PaymentTransaction;
import org.mla.finance.domain.PaymentTransactionStatus;
import org.mla.finance.domain.Project;
import org.mla.finance.domain.ProjectStatus;
import org.mla.finance.payment.pawapay.PawaPayProvider;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.PaymentChannelRepository;
import org.mla.finance.repository.PaymentTransactionRepository;
import org.mla.finance.repository.ProjectRepository;
import org.mla.finance.web.dto.ContributionResponse;
import org.mla.finance.web.dto.ContributionSummaryResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Pageable;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Liste des dons filtrée par collecte et par origine (en ligne / en direct), avec ses totaux. */
@SpringBootTest
@ActiveProfiles("dev")
@Transactional
class ContributionOriginFilterTest {

    @Autowired ContributionService service;
    @Autowired ProjectRepository projectRepository;
    @Autowired ContributionRepository contributionRepository;
    @Autowired PaymentTransactionRepository paymentTransactionRepository;
    @Autowired PaymentChannelRepository channelRepository;

    PaymentChannel cash;
    PaymentChannel momo;
    Project wedding;

    @BeforeEach
    void setUp() {
        cash = channelRepository.findByCode("CASH").orElseThrow();
        momo = channelRepository.findByCode("ORANGE_MONEY").orElseThrow();
        wedding = projectRepository.save(Project.builder().name("Mariage filtre origine").status(ProjectStatus.ACTIVE).build());
    }

    private Contribution save(PaymentChannel channel, PaymentTransaction tx, String amount) {
        return contributionRepository.save(Contribution.builder().project(wedding).paymentChannel(channel).paymentTransaction(tx)
            .amount(new BigDecimal(amount)).periodMonth(LocalDate.now().withDayOfMonth(1)).transactionDate(LocalDate.now()).build());
    }

    private PaymentTransaction tx(String provider, String depositId) {
        return paymentTransactionRepository.save(PaymentTransaction.builder().project(wedding).paymentChannel(momo)
            .amount(BigDecimal.ONE).reference("MLA-O" + UUID.randomUUID().toString().substring(0, 8))
            .provider(provider).depositId(depositId).status(PaymentTransactionStatus.CONFIRMED).build());
    }

    private ContributionFilter filter(ContributionOrigin origin) {
        return new ContributionFilter(wedding.getId(), null, null, null, null, null, null, null, null, null, null, origin);
    }

    @Test
    void splitsGiftsBetweenOnlineAndDirect() {
        save(momo, tx(PawaPayProvider.CODE, UUID.randomUUID().toString()), "8000");   // payé sur le site
        save(cash, null, "5000");                                                     // espèces saisies à la main
        save(cash, tx("MANUAL", null), "3000");                                       // déclaré sur le site, remis en main propre

        ContributionSummaryResponse all = service.summary(filter(null));
        assertThat(all.count()).isEqualTo(3);
        assertThat(all.total()).isEqualByComparingTo("16000");
        assertThat(all.onlineCount()).isEqualTo(1);
        assertThat(all.onlineTotal()).isEqualByComparingTo("8000");
        assertThat(all.directCount()).isEqualTo(2);
        assertThat(all.directTotal()).isEqualByComparingTo("8000");

        assertThat(service.search(filter(ContributionOrigin.ONLINE), Pageable.unpaged()).getContent())
            .extracting(ContributionResponse::amount).usingElementComparator(BigDecimal::compareTo)
            .containsExactly(new BigDecimal("8000"));
        assertThat(service.search(filter(ContributionOrigin.DIRECT), Pageable.unpaged()).getContent())
            .extracting(ContributionResponse::origin).containsOnly(ContributionOrigin.DIRECT).hasSize(2);
        assertThat(service.summary(filter(ContributionOrigin.ONLINE)).total()).isEqualByComparingTo("8000");
    }
}
