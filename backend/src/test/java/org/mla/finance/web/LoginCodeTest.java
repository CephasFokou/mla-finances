package org.mla.finance.web;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.User;
import org.mla.finance.domain.UserStatus;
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

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Connexion par code à 6 chiffres reçu par email. Limite de débit relevée : ces tests enchaînent les appels. */
@SpringBootTest(properties = "app.rate-limit.auth-requests-per-minute=10000")
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@Transactional
class LoginCodeTest {

    @Autowired MockMvc mockMvc;
    @Autowired UserRepository userRepository;
    @Autowired DonorRepository donorRepository;
    @MockBean EmailService emailService;

    User active;

    @BeforeEach
    void setUp() {
        active = userRepository.save(User.builder().email("code.actif@example.test").fullName("Code Actif")
            .status(UserStatus.ACTIVE).build());
    }

    private ResultActions request(String email) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login-code").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + email + "\"}"));
    }

    private ResultActions verifyCode(String email, String code) throws Exception {
        return mockMvc.perform(post("/api/v1/auth/login-code/verify").contentType(MediaType.APPLICATION_JSON)
            .content("{\"email\":\"" + email + "\",\"code\":\"" + code + "\"}"));
    }

    private String sentCode(User user) {
        ArgumentCaptor<String> code = ArgumentCaptor.forClass(String.class);
        verify(emailService).sendLoginCodeEmail(eq(user), code.capture(), anyLong());
        return code.getValue();
    }

    @Test
    void activeUserLogsInWithTheCodeOnlyOnce() throws Exception {
        request("Code.Actif@example.test").andExpect(status().isNoContent());
        String code = sentCode(active);
        assertThat(code).matches("\\d{6}");
        assertThat(userRepository.findById(active.getId()).orElseThrow().getLoginCodeHash()).isNotEqualTo(code);

        verifyCode("code.actif@example.test", code.substring(0, 3) + " " + code.substring(3))
            .andExpect(status().isOk()).andExpect(jsonPath("$.token").isNotEmpty());
        verifyCode("code.actif@example.test", code).andExpect(status().isUnauthorized());
    }

    @Test
    void unknownOrSuspendedEmailGetsTheSameAnswerAndNoEmail() throws Exception {
        userRepository.save(User.builder().email("code.suspendu@example.test").fullName("Suspendu")
            .status(UserStatus.SUSPENDED).build());
        request("personne@example.test").andExpect(status().isNoContent());
        request("code.suspendu@example.test").andExpect(status().isNoContent());
        verify(emailService, never()).sendLoginCodeEmail(any(), anyString(), anyLong());
    }

    @Test
    void fiveWrongCodesBlockTheCode() throws Exception {
        request("code.actif@example.test");
        String code = sentCode(active);
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            verifyCode("code.actif@example.test", wrong).andExpect(status().isUnauthorized());
        }
        verifyCode("code.actif@example.test", code).andExpect(status().isUnauthorized());
    }

    @Test
    void aNewCodeOnlyAfterOneMinute() throws Exception {
        request("code.actif@example.test");
        request("code.actif@example.test");
        verify(emailService, times(1)).sendLoginCodeEmail(any(), anyString(), anyLong());
        User u = userRepository.findById(active.getId()).orElseThrow();
        u.setLoginCodeSentAt(Instant.now().minusSeconds(61));
        request("code.actif@example.test");
        verify(emailService, times(2)).sendLoginCodeEmail(any(), anyString(), anyLong());
    }

    @Test
    void expiredCodeIsRefused() throws Exception {
        request("code.actif@example.test");
        String code = sentCode(active);
        userRepository.findById(active.getId()).orElseThrow().setLoginCodeExpiresAt(Instant.now().minusSeconds(1));
        verifyCode("code.actif@example.test", code).andExpect(status().isUnauthorized());
    }

    @Test
    void invitedMemberIsActivatedByTheCode() throws Exception {
        Donor donor = donorRepository.save(Donor.builder().displayName("Membre code").fullName("Membre Code")
            .memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
        User invited = userRepository.save(User.builder().email("code.invite@example.test").fullName("Membre Code")
            .status(UserStatus.PENDING_INVITATION).invitationToken("tok-code-invite").donor(donor).build());
        request("code.invite@example.test");
        verifyCode("code.invite@example.test", sentCode(invited)).andExpect(status().isOk());
        User after = userRepository.findById(invited.getId()).orElseThrow();
        assertThat(after.getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(after.getInvitationToken()).isNull();
    }

    @Test
    void invitedStaffKeepsTheInvitationLink() throws Exception {
        userRepository.save(User.builder().email("code.equipe@example.test").fullName("Equipe")
            .status(UserStatus.PENDING_INVITATION).invitationToken("tok-code-equipe").build());
        request("code.equipe@example.test").andExpect(status().isNoContent());
        verify(emailService, never()).sendLoginCodeEmail(any(), anyString(), anyLong());
    }

    private Donor memberFile(String name, String email, MemberStatus status) {
        return donorRepository.save(Donor.builder().displayName(name).fullName(name + " Fiche").email(email)
            .memberRole(MemberRole.MEMBRE).memberStatus(status).build());
    }

    @Test
    void aMemberWithAnEmailHasAnAccountByDefault() throws Exception {
        Donor donor = memberFile("Par défaut", "par.defaut@example.test", MemberStatus.ACTIVE);
        assertThat(userRepository.findByDonorId(donor.getId())).isEmpty();

        request("Par.Defaut@example.test").andExpect(status().isNoContent());
        User opened = userRepository.findByDonorId(donor.getId()).orElseThrow();
        assertThat(opened.getRoles()).extracting(r -> r.getName()).containsExactly("MEMBRE");
        // Aucune invitation : seul le code part.
        verify(emailService, never()).sendMemberInvitationEmail(any(), anyString());

        verifyCode("par.defaut@example.test", sentCode(opened)).andExpect(status().isOk())
            .andExpect(jsonPath("$.user.permissions[0]").value("VIEW_OWN_HISTORY"));
        assertThat(userRepository.findById(opened.getId()).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);
    }

    @Test
    void noDefaultAccountForAFormerMemberOrASharedEmail() throws Exception {
        Donor gone = memberFile("Parti", "parti@example.test", MemberStatus.LEFT);
        Donor a = memberFile("Couple A", "couple@example.test", MemberStatus.ACTIVE);
        Donor b = memberFile("Couple B", "couple@example.test", MemberStatus.ACTIVE);
        request("parti@example.test").andExpect(status().isNoContent());
        request("couple@example.test").andExpect(status().isNoContent());
        assertThat(userRepository.findByDonorId(gone.getId())).isEmpty();
        assertThat(userRepository.findByDonorId(a.getId())).isEmpty();
        assertThat(userRepository.findByDonorId(b.getId())).isEmpty();
        verify(emailService, never()).sendLoginCodeEmail(any(), anyString(), anyLong());
    }

    @Test
    void withoutTheWhatsAppTemplateOnlyEmailIsOffered() throws Exception {
        mockMvc.perform(get("/api/v1/auth/login-options")).andExpect(status().isOk())
            .andExpect(jsonPath("$.whatsapp").value(false));
        donorRepository.save(Donor.builder().displayName("Sans modèle").fullName("Sans Modele").email("sans.modele@example.test")
            .phone("690000010").memberRole(MemberRole.MEMBRE).memberStatus(MemberStatus.ACTIVE).build());
        request("690000010").andExpect(status().isNoContent());
        verify(emailService, never()).sendLoginCodeEmail(any(), anyString(), anyLong());
    }

    @Test
    void anEmptyIdentifierIsRefused() throws Exception {
        mockMvc.perform(post("/api/v1/auth/login-code").contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());
    }
}
