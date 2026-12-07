package org.mla.finance.service;

import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.mla.finance.domain.Contribution;
import org.mla.finance.domain.ContributionOrigin;
import org.mla.finance.domain.PaymentTransaction;
import org.mla.finance.payment.pawapay.PawaPayProvider;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;

final class ContributionSpecifications {

    private ContributionSpecifications() {
    }

    static Specification<Contribution> matching(ContributionFilter f) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (f.projectId() != null) {
                predicates.add(cb.equal(root.get("project").get("id"), f.projectId()));
            }
            if (f.categoryId() != null) {
                predicates.add(cb.equal(root.get("category").get("id"), f.categoryId()));
            }
            if (f.donorId() != null) {
                predicates.add(cb.equal(root.get("donor").get("id"), f.donorId()));
            }
            if (f.paymentChannelId() != null) {
                predicates.add(cb.equal(root.get("paymentChannel").get("id"), f.paymentChannelId()));
            }
            if (f.movementType() != null) {
                predicates.add(cb.equal(root.get("movementType"), f.movementType()));
            }
            if (f.anonymous() != null) {
                predicates.add(cb.equal(root.get("anonymous"), f.anonymous()));
            }
            if (f.periodMonth() != null) {
                predicates.add(cb.equal(root.get("periodMonth"), f.periodMonth().atDay(1)));
            }
            if (f.dateFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("transactionDate"), f.dateFrom()));
            }
            if (f.dateTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("transactionDate"), f.dateTo()));
            }
            if (f.nature() != null) {
                predicates.add(cb.equal(root.get("nature"), f.nature()));
            }
            if (f.activityId() != null) {
                predicates.add(cb.equal(root.get("activity").get("id"), f.activityId()));
            }
            if (f.origin() != null) {
                Predicate online = paidOnline(root, cb);
                predicates.add(f.origin() == ContributionOrigin.ONLINE ? online : cb.not(online));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    /** Même règle que {@link ContributionOrigin#of} ; jamais NULL, pour que sa négation reste fiable. */
    private static Predicate paidOnline(jakarta.persistence.criteria.Root<Contribution> root,
                                        jakarta.persistence.criteria.CriteriaBuilder cb) {
        Join<Contribution, PaymentTransaction> tx = root.join("paymentTransaction", JoinType.LEFT);
        Join<Contribution, Contribution> adjusted = root.join("adjustsContribution", JoinType.LEFT);
        Join<Contribution, PaymentTransaction> adjustedTx = adjusted.join("paymentTransaction", JoinType.LEFT);
        Predicate own = cb.and(
            cb.equal(cb.coalesce(tx.<String>get("provider"), ""), PawaPayProvider.CODE),
            cb.isNotNull(tx.get("depositId")));
        Predicate viaAdjusted = cb.and(
            cb.isNull(tx.get("id")),
            cb.equal(cb.coalesce(adjustedTx.<String>get("provider"), ""), PawaPayProvider.CODE),
            cb.isNotNull(adjustedTx.get("depositId")));
        return cb.or(own, viaAdjusted);
    }
}
