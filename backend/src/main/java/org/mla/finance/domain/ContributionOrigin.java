package org.mla.finance.domain;

import org.mla.finance.payment.pawapay.PawaPayProvider;

/**
 * D'où vient l'argent d'une entrée : payé en ligne sur le site (Mobile Money confirmé par PawaPay)
 * ou remis en direct (espèces, dépôt saisi à la main, ancien système). L'annulation d'un don suit
 * l'origine du don annulé.
 */
public enum ContributionOrigin {
    ONLINE,
    DIRECT;

    public static ContributionOrigin of(Contribution c) {
        PaymentTransaction tx = c.getPaymentTransaction();
        if (tx == null && c.getAdjustsContribution() != null) {
            tx = c.getAdjustsContribution().getPaymentTransaction();
        }
        return tx != null && PawaPayProvider.CODE.equals(tx.getProvider()) && tx.getDepositId() != null
            ? ONLINE : DIRECT;
    }
}
