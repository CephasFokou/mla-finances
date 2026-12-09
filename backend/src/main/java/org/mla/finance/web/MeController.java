package org.mla.finance.web;

import lombok.RequiredArgsConstructor;
import org.mla.finance.service.MyHistoryService;
import org.mla.finance.service.MyShortcutsService;
import org.mla.finance.service.MyStatementService;
import org.mla.finance.web.dto.MyHistoryResponse;
import org.mla.finance.web.dto.MyShortcutsResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Espace membre : l'historique et le relevé du compte connecté (jamais d'identifiant de membre en paramètre). */
@RestController
@RequestMapping("/api/v1/me")
@RequiredArgsConstructor
@PreAuthorize("hasAuthority('VIEW_OWN_HISTORY')")
public class MeController {

    private final MyHistoryService historyService;
    private final MyStatementService statementService;
    private final MyShortcutsService shortcutsService;

    @GetMapping("/history")
    public MyHistoryResponse history(@RequestParam(required = false) Integer year) {
        return historyService.history(year);
    }

    /** Liens vers le site de don : sa contribution mensuelle libre, contribuer pour un autre membre, collectes en cours. */
    @GetMapping("/shortcuts")
    public MyShortcutsResponse shortcuts() {
        return shortcutsService.shortcuts();
    }

    @GetMapping(value = "/statement.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> statement(@RequestParam(required = false) Integer year) {
        int y = year != null ? year : java.time.LocalDate.now(java.time.ZoneId.of("Africa/Douala")).getYear();
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"releve-mla-" + y + ".pdf\"")
            .contentType(MediaType.APPLICATION_PDF)
            .body(statementService.statement(y));
    }
}
