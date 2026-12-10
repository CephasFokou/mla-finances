package org.mla.finance.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
import org.mla.finance.reminder.whatsapp.KapsoClient;
import org.mla.finance.repository.DonorRepository;
import org.mla.finance.repository.UserRepository;
import org.mla.finance.service.EmailService;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Connexion par code reçu sur WhatsApp (modèle « authentification » configuré). */
@SpringBootTest(properties = {
    "app.rate-limit.auth-requests-per-minute=10000",
    "app.kapso.enabled=true",
    "app.kapso.api-key=test-key",
    "app.kapso.phone-number-id=123456",
    "app.kapso.template-login-code=mla_finance_code_connexion"
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class WhatsAppLoginCodeTest {

    private static final String TEMPLATE = "mla_finance_code_connexion";

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired DonorRepository donorRepository;
    @MockBean EmailService emailService;
    @MockBean KapsoClient kapso;

    @BeforeEach
    void setUp() {
        when(kapso.sendLoginCode(anyString(), anyString(), anyString()))
            .thenReturn(new KapsoClient.Result(true, "wamid.code", null));
    }

    private Donor member(String name, String email, String phone) {
        return donorRepository.save(Donor.builder().displayName(name).fullName(name + " Fiche").email(email).phone(phone)
            .memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
    }

    private ResultActions request(String identifier) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login-code").contentType(MediaType.APPLICATION_JSON)
            .content("{\"identifier\":\"" + identifier + "\"}"));
    }

    private ResultActions verifyCode(String identifier, String code) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login-code/verify").contentType(MediaType.APPLICATION_JSON)
            .content("{\"identifier\":\"" + identifier + "\",\"code\":\"" + code + "\"}"));
    }

    private String sentCode(String to) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(kapso).sendLoginCode(eq(to), eq(TEMPLATE), code.capture());
        return code.getValue();
    }

    @Test
    void theLoginScreenOffersWhatsApp() throws Exception {
        mockMvc.perform(get("/api/v1/auth/login-options")).andExpect(status().isOk())
            .andExpect(jsonPath("$.whatsapp").value(true));
    }

    @Test
    void aMemberLogsInWithTheCodeReceivedOnWhatsApp() throws Exception {
        Donor donor = member("Wa Membre", "wa.membre@example.test", "6 90 00 00 01");

        request("+237 690 00 00 01").andExpect(status().isNoContent());
        String code = sentCode("237690000001");
        verify(emailService, never()).sendLoginCodeEmail(any(), anyString(), anyLong());
        User opened = userRepository.findByDonorId(donor.getId()).orElseThrow();
        assertThat(opened.getStatus()).isEqualTo(UserStatus.PENDING_INVITATION);

        verifyCode("690000001", code).andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
        assertThat(userRepository.findById(opened.getId()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void anOldEightDigitNumberStillFindsTheMember() throws Exception {
        member("Wa Ancien", "wa.ancien@example.test", "237690000002");
        request("23790000002").andExpect(status().isNoContent());
        sentCode("237690000002");
    }

    @Test
    void noCodeForAnUnknownOrSharedNumberOrAFileWithoutEmail() throws Exception {
        member("Wa Couple A", "wa.a@example.test", "690000003");
        member("Wa Couple B", "wa.b@example.test", "690000003");
        Donor noEmail = member("Wa Sans", null, "690000004");
        request("690000003").andExpect(status().isNoContent());
        request("690000004").andExpect(status().isNoContent());
        request("690000099").andExpect(status().isNoContent());
        verify(kapso, never()).sendLoginCode(anyString(), anyString(), anyString());
        assertThat(userRepository.findByDonorId(noEmail.getId())).isEmpty();
    }

    @Test
    void aFailedSendCanBeAskedAgainAtOnce() throws Exception {
        member("Wa Echec", "wa.echec@example.test", "690000005");
        when(kapso.sendLoginCode(anyString(), anyString(), anyString()))
            .thenReturn(new KapsoClient.Result(false, null, "Refus Kapso"));
        request("690000005");
        request("690000005");
        verify(kapso, times(2)).sendLoginCode(eq("237690000005"), eq(TEMPLATE), anyString());
    }

    @Test
    void theEmailStillWorksAlongside() throws Exception {
        User staff = userRepository.save(User.builder().email("wa.staff@example.test").fullName("Staff")
            .status(UserStatus.ACTIVE).build());
        request("wa.staff@example.test").andExpect(status().isNoContent());
        verify(emailService).sendLoginCodeEmail(eq(staff), anyString(), anyLong());
        verify(kapso, never()).sendLoginCode(anyString(), anyString(), anyString());
    }
}
