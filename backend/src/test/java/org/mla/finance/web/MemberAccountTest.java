package org.mla.finance.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.DonationCategory;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.MovementNature;
import org.mla.finance.domain.PaymentChannel;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.repository.ContributionRepository;
import org.mla.finance.repository.DonationCategoryRepository;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.PaymentChannelRepository;
import org.mla.finance.repository.RoleRepository;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.service.EmailService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Comptes membre : création par un admin, accès limité à /api/v1/me/** (son historique, son relevé), et rien d'autre.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class MemberAccountTest {

    @Autowired MockMvc mockMvc;
    @Autowired ObjectMapper objectMapper;
    @Autowired DonorRepository donorRepository;
    @Autowired UserRepository userRepository;
    @Autowired ContributionRepository contributionRepository;
    @Autowired DonationCategoryRepository categoryRepository;
    @Autowired PaymentChannelRepository channelRepository;
    @Autowired RoleRepository roleRepository;
    @MockBean EmailService emailService;

    Donor ruth;
    Donor other;

    @BeforeEach
    void setUp() {
        ruth = donorRepository.save(Donor.builder().displayName("Ruth compte").fullName("Ruth Compte")
            .email("ruth.compte@example.test").memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
        other = donorRepository.save(Donor.builder().displayName("Autre compte").fullName("Autre Compte")
            .memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
        DonationCategory mainFund = categoryRepository.findFirstByMainFundTrue().orElseThrow();
        PaymentChannel cash = channelRepository.findByCode("CASH").orElseThrow();
        int year = LocalDate.now().getYear();
        contributionRepository.save(Contribution.builder().category(mainFund).donor(ruth).paymentChannel(cash)
            .nature(MovementNature.MONTHLY_CONTRIBUTION).amount(new BigDecimal("2000"))
            .periodMonth(LocalDate.of(year, 1, 1)).transactionDate(LocalDate.of(year, 1, 5)).build());
        contributionRepository.save(Contribution.builder().category(mainFund).donor(other).paymentChannel(cash)
            .nature(MovementNature.MONTHLY_CONTRIBUTION).amount(new BigDecimal("7000"))
            .periodMonth(LocalDate.of(year, 1, 1)).transactionDate(LocalDate.of(year, 1, 5)).build());
    }

    private static RequestPostProcessor as(String subject, String... permissions) {
        return jwt().jwt(b -> b.subject(subject).claim("permissions", List.of(permissions)))
            .authorities(java.util.Arrays.stream(permissions).map(p -> (GrantedAuthority) new SimpleGrantedAuthority(p)).toList());
    }

    private User createAccountForRuth() throws Exception {
        mockMvc.perform(post("/api/v1/members/" + ruth.getId() + "/account").with(as("999", "MANAGE_USERS")))
            .andExpect(status().isCreated());
        return userRepository.findByDonorId(ruth.getId()).orElseThrow();
    }

    @Test
    void adminCreatesAMemberAccountLinkedToTheFile() throws Exception {
        User user = createAccountForRuth();
        assertThat(user.getEmail()).isEqualTo("ruth.compte@example.test");
        assertThat(user.getStatus()).isEqualTo(UserStatus.PENDING_INVITATION);
        assertThat(user.getRoles()).extracting(r -> r.getName()).containsExactly("MEMBRE");
        // Une seule fois par fiche.
        mockMvc.perform(post("/api/v1/members/" + ruth.getId() + "/account").with(as("999", "MANAGE_USERS")))
            .andExpect(status().isConflict());
    }

    @Test
    void memberWithoutEmailCannotGetAnAccount() throws Exception {
        mockMvc.perform(post("/api/v1/members/" + other.getId() + "/account").with(as("999", "MANAGE_USERS")))
            .andExpect(status().is4xxClientError());
        assertThat(userRepository.findByDonorId(other.getId())).isEmpty();
    }

    @Test
    void onlyUserAdminsCreateAccounts() throws Exception {
        mockMvc.perform(post("/api/v1/members/" + ruth.getId() + "/account").with(as("999", "MANAGE_CONTRIBUTIONS")))
            .andExpect(status().isForbidden());
    }

    @Test
    void memberSeesOnlyHisOwnHistory() throws Exception {
        User user = createAccountForRuth();
        String json = mockMvc.perform(get("/api/v1/me/history").with(as(user.getId().toString(), "VIEW_OWN_HISTORY")))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode body = objectMapper.readTree(json);
        assertThat(body.get("name").asText()).isEqualTo("Ruth compte");
        assertThat(body.get("monthlyTotal").decimalValue()).isEqualByComparingTo("2000");
        assertThat(body.get("months").get(0).get("status").asText()).isEqualTo("PAID");
        assertThat(body.get("entries")).hasSize(1);
    }

    @Test
    void memberDownloadsHisStatement() throws Exception {
        User user = createAccountForRuth();
        mockMvc.perform(get("/api/v1/me/statement.pdf").with(as(user.getId().toString(), "VIEW_OWN_HISTORY")))
            .andExpect(status().isOk())
            .andExpect(header().string("Content-Type", "application/pdf"));
    }

    @Test
    void memberCannotReadAnythingElse() throws Exception {
        User user = createAccountForRuth();
        RequestPostProcessor member = as(user.getId().toString(), "VIEW_OWN_HISTORY");
        for (String url : List.of("/api/v1/contributions", "/api/v1/members", "/api/v1/users", "/api/v1/reports/overview",
            "/api/v1/withdrawals", "/api/v1/donors", "/api/v1/reports/audit", "/api/v1/projects")) {
            mockMvc.perform(get(url).with(member)).andExpect(status().isForbidden());
        }
    }

    @Test
    void staffWithoutLinkedFileHasNoPersonalHistory() throws Exception {
        mockMvc.perform(get("/api/v1/me/history").with(as("999", "MANAGE_CONTRIBUTIONS")))
            .andExpect(status().isForbidden());
    }

    @Test
    void resendingAMemberInvitationKeepsTheMemberWording() throws Exception {
        User user = createAccountForRuth();
        mockMvc.perform(post("/api/v1/users/" + user.getId() + "/resend-invitation").with(as("999", "MANAGE_USERS")))
            .andExpect(status().isOk());
        verify(emailService, times(2)).sendMemberInvitationEmail(any(), anyString());
        verify(emailService, never()).sendInvitationEmail(any(), anyString());
    }

    @Test
    void memberGetsLinksToTheDonationSite() throws Exception {
        User user = createAccountForRuth();
        String json = mockMvc.perform(get("/api/v1/me/shortcuts").with(as(user.getId().toString(), "VIEW_OWN_HISTORY")))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        JsonNode body = objectMapper.readTree(json);
        assertThat(body.get("siteUrl").asText()).endsWith("/");
        // Janvier est payé : il n'est jamais proposé dans « Ma contribution mensuelle libre ».
        String january = LocalDate.now().getYear() + "-01";
        body.get("payMineMonths").forEach(m -> assertThat(m.asText()).isNotEqualTo(january));
        if (!body.get("payMineUrl").isNull()) {
            assertThat(body.get("payMineUrl").asText()).contains("?contribuer=" + ruth.getId());
        }
        body.get("openCollections").forEach(c ->
            assertThat(c.get("contributeUrl").asText()).contains("?collecte=" + c.get("id").asLong()));
    }

    @Test
    void staffCannotOpenMemberShortcuts() throws Exception {
        mockMvc.perform(get("/api/v1/me/shortcuts").with(as("999", "MANAGE_CONTRIBUTIONS")))
            .andExpect(status().isForbidden());
    }

    @Test
    void memberRoleIsNeverGivenByHandToAStaffAccount() throws Exception {
        Long memberRole = roleRepository.findByName("MEMBRE").orElseThrow().getId();
        Long staffRole = roleRepository.findAll().stream().filter(r -> !r.getName().equals("MEMBRE")).findFirst()
            .orElseThrow().getId();
        // À l'invitation d'un membre de l'équipe.
        mockMvc.perform(post("/api/v1/users").with(as("999", "MANAGE_USERS")).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"equipe.role@example.test\",\"fullName\":\"Equipe Role\",\"roleIds\":["
                    + memberRole + "]}"))
            .andExpect(status().is4xxClientError());
        // En modifiant les rôles d'un compte sans fiche.
        User staff = userRepository.save(User.builder().email("staff.role@example.test").fullName("Staff Role")
            .status(UserStatus.ACTIVE).build());
        mockMvc.perform(put("/api/v1/users/" + staff.getId() + "/roles").with(as("999", "MANAGE_USERS"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"roleIds\":[" + staffRole + "," + memberRole + "]}"))
            .andExpect(status().is4xxClientError());
    }

    @Test
    void aMemberGivenStaffRolesKeepsHisHistory() throws Exception {
        User user = createAccountForRuth();
        Long staffRole = roleRepository.findAll().stream().filter(r -> !r.getName().equals("MEMBRE")).findFirst()
            .orElseThrow().getId();
        mockMvc.perform(put("/api/v1/users/" + user.getId() + "/roles").with(as("999", "MANAGE_USERS"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"roleIds\":[" + staffRole + "]}"))
            .andExpect(status().isOk());
        assertThat(userRepository.findById(user.getId()).orElseThrow().getRoles()).extracting(r -> r.getName())
            .contains("MEMBRE");
    }

    @Test
    void ownHistoryStaysAMemberThing() throws Exception {
        Long memberRole = roleRepository.findByName("MEMBRE").orElseThrow().getId();
        Long staffRole = roleRepository.findAll().stream().filter(r -> !r.getName().equals("MEMBRE")).findFirst()
            .orElseThrow().getId();
        mockMvc.perform(put("/api/v1/roles/" + memberRole + "/permissions").with(as("999", "MANAGE_USERS"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"permissions\":[\"MANAGE_CONTRIBUTIONS\"]}"))
            .andExpect(status().is4xxClientError());
        mockMvc.perform(put("/api/v1/roles/" + staffRole + "/permissions").with(as("999", "MANAGE_USERS"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"permissions\":[\"VIEW_OWN_HISTORY\"]}"))
            .andExpect(status().is4xxClientError());
    }
}
