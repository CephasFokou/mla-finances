package org.mla.finance.reminder;

import lombok.RequiredArgsConstructor;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.DonationCategory;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.MovementNature;
import org.mla.finance.domain.PaymentChannel;
import org.mla.finance.domain.Reminder;
import org.mla.finance.domain.ReminderCase;
import org.mla.finance.domain.ReminderCaseStatus;
import org.mla.finance.domain.ReminderChannel;
import org.mla.finance.domain.ReminderDelivery;
import org.mla.finance.domain.ReminderDeliveryStatus;
import org.mla.finance.domain.ReminderReason;
import org.mla.finance.domain.ReminderResponse;
import org.mla.finance.domain.ReminderResponseType;
import org.mla.finance.domain.ReminderTrigger;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.DonationCategoryRepository;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.PaymentChannelRepository;
import org.mla.finance.repository.ReminderCaseRepository;
import org.mla.finance.repository.ReminderDeliveryRepository;
import org.mla.finance.repository.ReminderRepository;
import org.mla.finance.repository.ReminderResponseRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Données de test des relances, pour le serveur local uniquement (profil dev, base H2 en mémoire) : sept membres
 * « (test) » aux situations variées, sur le mois en cours et le mois précédent (arriéré encore relançable).
 * <ul>
 *   <li>Awa : à jour les deux mois.</li>
 *   <li>Bertrand : rien payé, email + WhatsApp : relançable.</li>
 *   <li>Clarisse : rien payé, numéro seul.</li>
 *   <li>David : rien payé, aucun contact (bouton grisé « Aucun contact »).</li>
 *   <li>Esther : relancée le mois dernier, a répondu « Bien reçu » (à lire).</li>
 *   <li>Fabrice : relancé, dit « C'est déjà fait » mais rien trouvé (à vérifier).</li>
 *   <li>Grâce : payé ce mois-ci seulement.</li>
 * </ul>
 * Contacts fictifs : emails en {@code @example.test} (domaine réservé, jamais distribuable) et numéros 23769900000x.
 * Rien n'est envoyé au démarrage. Jamais en production : même garde-fous que {@code DevAdminSeeder}.
 */
@Component
@Profile("dev")
@ConditionalOnProperty(name = "app.migrate-only", havingValue = "false", matchIfMissing = true)
@Order(20)
@RequiredArgsConstructor
public class DevReminderSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DevReminderSeeder.class);
    private static final String MARKER = "Awa (test)";

    private final DonorRepository donorRepository;
    private final DonationCategoryRepository categoryRepository;
    private final PaymentChannelRepository channelRepository;
    private final ContributionRepository contributionRepository;
    private final ReminderCaseRepository caseRepository;
    private final ReminderRepository reminderRepository;
    private final ReminderDeliveryRepository deliveryRepository;
    private final ReminderResponseRepository responseRepository;

    /** Faux dans les tests automatiques (src/test/resources) : ils comptent les membres eux-mêmes. */
    @Value("${app.dev-seed.reminders:true}")
    private boolean enabled;

    @Override
    @Transactional
    public void run(String... args) {
        if (!enabled || donorRepository.existsByDisplayNameIgnoreCase(MARKER)) {
            return;
        }
        DonationCategory mainFund = categoryRepository.findFirstByMainFundTrue().orElse(null);
        PaymentChannel cash = channelRepository.findByCode("CASH").orElse(null);
        if (mainFund == null || cash == null) {
            log.warn("Données de test des relances non créées : caisse principale ou moyen « CASH » introuvable.");
            return;
        }
        LocalDate thisMonth = LocalDate.now(ReminderClock.ZONE).withDayOfMonth(1);
        LocalDate lastMonth = thisMonth.minusMonths(1);
        Instant now = Instant.now();

        Donor awa = member(MARKER, MemberRole.RESPONSABLE, "awa", "237699000001");
        Donor bertrand = member("Bertrand (test)", MemberRole.RESPONSABLE, "bertrand", "237699000002");
        member("Clarisse (test)", MemberRole.MEMBRE, null, "237699000003");
        member("David (test)", MemberRole.MEMBRE, null, null);
        Donor esther = member("Esther (test)", MemberRole.MEMBRE, "esther", "237699000005");
        Donor fabrice = member("Fabrice (test)", MemberRole.RESPONSABLE, "fabrice", "237699000006");
        Donor grace = member("Grâce (test)", MemberRole.MEMBRE, "grace", null);

        monthly(awa, mainFund, cash, lastMonth, "10000");
        monthly(awa, mainFund, cash, thisMonth, "10000");
        monthly(grace, mainFund, cash, thisMonth, "2000");

        // Mois précédent : Esther a accusé réception, Fabrice dit avoir payé (non retrouvé). Les deux sont « à lire ».
        ReminderCase estherCase = remindedCase(esther, lastMonth, ReminderCaseStatus.ACCUSE, now.minus(Duration.ofDays(6)));
        response(estherCase, ReminderResponseType.ACK, "Bien reçu", now.minus(Duration.ofDays(5)));
        ReminderCase fabriceCase = remindedCase(fabrice, lastMonth, ReminderCaseStatus.DECLARE_NON_RETROUVE,
            now.minus(Duration.ofDays(4)));
        response(fabriceCase, ReminderResponseType.DONE, "C'est déjà fait", now.minus(Duration.ofDays(3)));
        // Bertrand : une relance envoyée le mois dernier, sans réponse.
        remindedCase(bertrand, lastMonth, ReminderCaseStatus.EN_ATTENTE_REPONSE, now.minus(Duration.ofDays(9)));

        log.info("Données de test des relances créées : 7 membres « (test) », mois {} et {}.", lastMonth, thisMonth);
    }

    private Donor member(String name, MemberRole role, String emailUser, String phone) {
        String first = name.replace(" (test)", "");
        return donorRepository.save(Donor.builder()
            .displayName(name).firstName(first).lastName("Test").fullName(first + " Test")
            .memberRole(role).memberStatus(MemberStatus.ACTIVE)
            .email(emailUser == null ? null : emailUser + "@example.test")
            .phone(phone)
            .remark("Donnée de test locale (relances)")
            .build());
    }

    private void monthly(Donor donor, DonationCategory mainFund, PaymentChannel cash, LocalDate month, String amount) {
        contributionRepository.save(Contribution.builder()
            .category(mainFund).donor(donor).paymentChannel(cash)
            .nature(MovementNature.MONTHLY_CONTRIBUTION)
            .amount(new BigDecimal(amount))
            .periodMonth(month)
            .transactionDate(month.plusDays(4))
            .build());
    }

    private ReminderCase remindedCase(Donor donor, LocalDate month, ReminderCaseStatus status, Instant sentAt) {
        boolean answered = status == ReminderCaseStatus.ACCUSE || status == ReminderCaseStatus.DECLARE_NON_RETROUVE;
        ReminderCase rc = caseRepository.save(ReminderCase.builder()
            .donor(donor).reason(ReminderReason.MONTHLY_CONTRIBUTION).periodMonth(month)
            .caseKey(ReminderCase.monthKey(month)).status(status).reminderCount(1)
            .nextAllowedAt(sentAt.plus(Duration.ofDays(3)))
            .needsAttention(answered)
            .lastResponse(status == ReminderCaseStatus.ACCUSE ? "ACK" : answered ? "DONE" : null)
            .build());
        Reminder reminder = reminderRepository.save(Reminder.builder()
            .reminderCase(rc).sequenceNo(1).trigger(ReminderTrigger.MANUAL).sentAt(sentAt).build());
        if (donor.getEmail() != null) {
            deliveryRepository.save(ReminderDelivery.builder().reminder(reminder).channel(ReminderChannel.EMAIL)
                .recipient(donor.getEmail()).status(ReminderDeliveryStatus.DELIVERED).build());
        }
        if (donor.getPhone() != null) {
            deliveryRepository.save(ReminderDelivery.builder().reminder(reminder).channel(ReminderChannel.WHATSAPP)
                .recipient(donor.getPhone()).status(answered ? ReminderDeliveryStatus.READ : ReminderDeliveryStatus.SENT)
                .build());
        }
        return rc;
    }

    private void response(ReminderCase rc, ReminderResponseType type, String text, Instant at) {
        responseRepository.save(ReminderResponse.builder()
            .reminderCase(rc).channel(ReminderChannel.WHATSAPP).type(type).rawText(text).receivedAt(at).build());
    }
}
