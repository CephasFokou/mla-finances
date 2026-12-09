package org.mla.finance.service;

import lombok.RequiredArgsConstructor;
import org.mla.finance.voucher.VoucherPdfRenderer;
import org.mla.finance.web.dto.MyHistoryResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.YearMonth;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.TextStyle;
import java.util.Locale;

/** Relevé PDF de l'année du membre connecté (mêmes données que son espace, même charte que le bon de décaissement). */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class MyStatementService {

    private static final Locale FR = Locale.FRENCH;
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy 'à' HH:mm");

    private final MyHistoryService historyService;
    private final VoucherPdfRenderer renderer;

    public byte[] statement(Integer year) {
        return renderer.render(xhtml(historyService.history(year), ZonedDateTime.now(MyHistoryService.DOUALA)));
    }

    String xhtml(MyHistoryResponse h, ZonedDateTime editedAt) {
        StringBuilder b = new StringBuilder(8000);
        b.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<html xmlns=\"http://www.w3.org/1999/xhtml\" lang=\"fr\"><head>")
            .append("<title>Relevé ").append(h.year()).append(" - ").append(esc(h.name())).append("</title>")
            .append("<meta name=\"author\" content=\"MLA Finance\"/><style>").append(CSS).append("</style></head><body>");
        b.append("<div class=\"foot\">Relevé généré par MLA Finance le ").append(esc(DATE_TIME.format(editedAt)))
            .append(" (heure de Yaoundé). Pour toute question, contactez le secrétariat du MLA.</div>");
        b.append("<div class=\"ribbon\"><span class=\"r1\"></span><span class=\"r2\"></span><span class=\"r3\"></span>")
            .append("<span class=\"r4\"></span><span class=\"r5\"></span></div>");
        b.append("<table class=\"head\"><tr><td class=\"logo\"><img src=\"").append(renderer.logoDataUri())
            .append("\" alt=\"ICC\"/></td><td><div class=\"org\">MLA, Impact Centre Chrétien Yaoundé</div>")
            .append("<div class=\"sub\">MLA Finance</div></td><td class=\"edited\">Édité le<br/><strong>")
            .append(esc(DATE.format(editedAt))).append("</strong></td></tr></table>");
        b.append("<h1>Relevé de contributions ").append(h.year()).append("</h1>")
            .append("<div class=\"ref\">").append(esc(h.name())).append("</div>");

        b.append("<table class=\"totals\"><tr>")
            .append(total("Contributions mensuelles", h.monthlyTotal()))
            .append(total("Dons aux collectes et autres", h.otherTotal()))
            .append(total("Total de l'année", h.total()))
            .append("</tr></table>");

        b.append("<h2>Contributions mensuelles, mois par mois</h2><table class=\"grid\"><tr>");
        for (int i = 0; i < h.months().size(); i++) {
            MyHistoryResponse.Month m = h.months().get(i);
            if (i == 6) {
                b.append("</tr><tr>");
            }
            String label = YearMonth.parse(m.month()).getMonth().getDisplayName(TextStyle.SHORT, FR);
            String cls = switch (m.status()) {
                case "PAID" -> "paid";
                case "UNPAID" -> "unpaid";
                default -> "future";
            };
            b.append("<td class=\"").append(cls).append("\"><div class=\"m\">").append(esc(label)).append("</div><div class=\"v\">")
                .append(switch (m.status()) {
                    case "PAID" -> esc(fcfa(m.amount()));
                    case "UNPAID" -> "Non versé";
                    default -> "—";
                }).append("</div></td>");
        }
        b.append("</tr></table>");

        b.append("<h2>Détail des versements</h2>");
        if (h.entries().isEmpty()) {
            b.append("<p class=\"note\">Aucun versement enregistré pour ").append(h.year()).append(".</p>");
        } else {
            b.append("<table class=\"rows\"><tr><th>Date</th><th>Nature</th><th>Pour</th><th>Moyen</th><th class=\"num\">Montant</th></tr>");
            for (MyHistoryResponse.Entry e : h.entries()) {
                String what = e.periodMonth() != null
                    ? e.nature() + " (" + YearMonth.parse(e.periodMonth()).getMonth().getDisplayName(TextStyle.FULL, FR) + ")"
                    : e.nature();
                b.append("<tr><td>").append(e.date() != null ? esc(DATE.format(e.date())) : "—").append("</td><td>")
                    .append(esc(what)).append("</td><td>").append(esc(e.envelope())).append("</td><td>")
                    .append(esc(e.channel())).append("</td><td class=\"num\">").append(esc(fcfa(e.amount()))).append("</td></tr>");
            }
            b.append("</table>");
        }
        b.append("<p class=\"note\">Mois payé : le mois que la contribution règle, même si l'argent est arrivé plus tard. ")
            .append("Les montants négatifs sont des corrections d'une saisie précédente.</p>");
        b.append("</body></html>");
        return b.toString();
    }

    private static String total(String label, BigDecimal amount) {
        return "<td><div class=\"label\">" + esc(label) + "</div><div class=\"figures\">" + esc(fcfa(amount)) + "</div></td>";
    }

    static String fcfa(BigDecimal amount) {
        DecimalFormatSymbols symbols = new DecimalFormatSymbols(FR);
        symbols.setGroupingSeparator(' ');
        return new DecimalFormat("#,##0", symbols).format(amount == null ? BigDecimal.ZERO : amount) + " FCFA";
    }

    /** Échappement XML (et non HTML : pas d'entités nommées comme &agrave;, inconnues du XHTML). */
    private static String esc(String s) {
        if (s == null) {
            return "";
        }
        StringBuilder out = new StringBuilder(s.length());
        for (char c : s.toCharArray()) {
            switch (c) {
                case '&' -> out.append("&amp;");
                case '<' -> out.append("&lt;");
                case '>' -> out.append("&gt;");
                case '"' -> out.append("&quot;");
                case '\'' -> out.append("&#39;");
                default -> {
                    if (c >= 0x20 || c == '\n' || c == '\t') {
                        out.append(c);
                    }
                }
            }
        }
        return out.toString();
    }

    private static final String CSS = """
        @page { size: A4 portrait; margin: 14mm 16mm 22mm 16mm;
          @bottom-center { content: element(foot); } }
        body { font-family: 'MLA Sans'; font-size: 10pt; color: #1f1a24; line-height: 1.35; }
        .ribbon { height: 4px; margin-bottom: 10px; }
        .ribbon span { display: inline-block; width: 20%; height: 4px; }
        .r1 { background: #70358e; } .r2 { background: #16a5da; } .r3 { background: #df3a3a; }
        .r4 { background: #72bf5b; } .r5 { background: #f9d03b; }
        table { border-collapse: collapse; width: 100%; }
        .head td { vertical-align: middle; }
        .head .logo { width: 52px; }
        .head .logo img { width: 44px; }
        .org { font-weight: 700; font-size: 12.5pt; color: #3a065b; }
        .sub { font-size: 8.5pt; color: #6b6372; }
        .edited { text-align: right; font-size: 8.5pt; color: #6b6372; width: 130px; }
        .edited strong { color: #1f1a24; font-size: 9.5pt; }
        h1 { font-size: 18pt; color: #5f148b; margin: 16px 0 2px 0; font-weight: 700; }
        .ref { font-size: 11pt; font-weight: 700; margin-bottom: 12px; }
        .totals td { width: 33.3%; background: #f3ecf8; border: 4px solid #fff; padding: 8px 10px; vertical-align: top; }
        .totals .label { font-size: 8pt; text-transform: uppercase; letter-spacing: 0.5px; color: #5f148b; }
        .totals .figures { font-size: 13pt; font-weight: 700; color: #3a065b; }
        h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.6px; color: #5f148b;
          border-bottom: 1px solid #dccbe8; padding-bottom: 3px; margin: 14px 0 6px 0; }
        .grid td { width: 16.6%; border: 1px solid #dccbe8; padding: 5px 6px; vertical-align: top; }
        .grid .m { font-size: 8pt; text-transform: uppercase; color: #6b6372; }
        .grid .v { font-size: 9.5pt; font-weight: 700; }
        .grid .paid { background: #e7f4e1; }
        .grid .paid .v { color: #2d6a1b; }
        .grid .unpaid .v { color: #b42828; font-weight: 400; }
        .grid .future .v { color: #9a90a2; font-weight: 400; }
        .rows th { text-align: left; font-size: 8.5pt; color: #6b6372; font-weight: 400; border-bottom: 1px solid #dccbe8;
          padding: 3px 6px 3px 0; }
        .rows td { padding: 4px 6px 4px 0; border-bottom: 1px solid #f0e8f5; vertical-align: top; }
        .num { text-align: right; white-space: nowrap; }
        .note { font-size: 8.5pt; color: #6b6372; margin-top: 8px; }
        .foot { position: running(foot); font-size: 7.5pt; color: #6b6372; text-align: center;
          border-top: 1px solid #dccbe8; padding-top: 4px; }
        """;
}
