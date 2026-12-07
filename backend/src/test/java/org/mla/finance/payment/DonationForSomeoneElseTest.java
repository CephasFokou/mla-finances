package org.mla.finance.payment;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.PaymentTransaction;
import org.mla.finance.domain.Project;
import org.mla.finance.domain.ProjectStatus;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.PaymentChannelRepository;
import org.mla.finance.repository.PaymentTransactionRepository;
import org.mla.finance.repository.ProjectRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Don saisi pour quelqu'un d'autre : une personne enregistre sur le site, avec son propre numéro,
 * les dons en espèces reçus d'autres personnes. Le don revient à la personne nommée, pas à celle dont
 * le numéro a été saisi. Quand le nom correspond, le contact rattache toujours le don à sa fiche.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestPropertySource(properties = {
    "app.rate-limit.public-requests-per-minute=10000"
})
@Transactional
class DonationForSomeoneElseTest {

    private static final String ARIELLE_PHONE = "237691234567";

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired DonorRepository donorRepository;
    @Autowired ProjectRepository projectRepository;
    @Autowired PaymentChannelRepository paymentChannelRepository;
    @Autowired PaymentTransactionRepository paymentTransactionRepository;
    @Autowired ContributionRepository contributionRepository;

    Donor arielle;
    Project wedding;
    long cash;

    private static RequestPostProcessor admin() {
        List<String> permissions = List.of("MANAGE_CONTRIBUTIONS");
        return jwt().jwt(b -> b.subject("999").claim("permissions", permissions))
            .authorities(permissions.stream().map(p -> (GrantedAuthority) new SimpleGrantedAuthority(p)).toList());
    }

    @BeforeEach
    void setUp() {
        arielle = donorRepository.save(Donor.builder().fullName("Arielle Ngo Test").displayName("Arielle")
            .firstName("Arielle").phone(ARIELLE_PHONE)
            .memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
        wedding = projectRepository.save(Project.builder().name("Mariage de Stanzi (test)").status(ProjectStatus.ACTIVE).build());
        cash = paymentChannelRepository.findByCode("CASH").orElseThrow().getId();
    }

    /** Don manuel saisi sur le site puis confirmé par le secrétariat ; renvoie la contribution créée. */
    private Contribution giveAndConfirm(String donorName, String contact) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("projectId", wedding.getId());
        body.put("paymentChannelId", cash);
        body.put("amount", 8000);
        body.put("donorName", donorName);
        body.put("donorContact", contact);
        String json = mockMvc.perform(post("/api/v1/public/donations").contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(body)))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        String reference = objectMapper.readTree(json).get("reference").asText();
        PaymentTransaction tx = paymentTransactionRepository.findByReference(reference).orElseThrow();
        mockMvc.perform(post("/api/v1/payment-transactions/" + tx.getId() + "/confirm").with(admin()))
            .andExpect(status().isOk());
        return contributionRepository.findAll().stream()
            .filter(c -> c.getPaymentTransaction() != null && c.getPaymentTransaction().getId().equals(tx.getId()))
            .findFirst().orElseThrow();
    }

    @Test
    void giftRecordedWithSomeoneElsesNumberGoesToTheNamedDonor() throws Exception {
        Contribution c = giveAndConfirm("Pierette", ARIELLE_PHONE);

        assertThat(c.getDonor().getId()).isNotEqualTo(arielle.getId());
        assertThat(c.getDonor().getFullName()).isEqualTo("Pierette");
        // Le numéro est celui d'Arielle : il n'est pas copié sur la fiche de Pierette.
        assertThat(c.getDonor().getPhone()).isNull();
    }

    @Test
    void sameNumberWrittenDifferentlyStillDoesNotStealTheGift() throws Exception {
        Contribution c = giveAndConfirm("Tonton Israël", "691234567");
        assertThat(c.getDonor().getId()).isNotEqualTo(arielle.getId());
        assertThat(c.getDonor().getFullName()).isEqualTo("Tonton Israël");
    }

    @Test
    void ownGiftWithOwnNumberStillGoesToTheMember() throws Exception {
        assertThat(giveAndConfirm("arielle", ARIELLE_PHONE).getDonor().getId()).isEqualTo(arielle.getId());
        assertThat(giveAndConfirm("Ngo Arielle", "691234567").getDonor().getId()).isEqualTo(arielle.getId());
        assertThat(giveAndConfirm("Arièlle N.", ARIELLE_PHONE).getDonor().getId()).isEqualTo(arielle.getId());
    }
}
