package org.mla.finance.web.dto;

import org.mla.finance.domain.Donor;
import org.mla.finance.domain.MemberRole;
import org.mla.finance.domain.MemberStatus;
import org.mla.finance.domain.UserStatus;

public record MemberResponse(
    Long id,
    String displayName,
    String firstName,
    String lastName,
    String fullName,
    MemberRole memberRole,
    MemberStatus memberStatus,
    String email,
    String phone,
    String remark,
    /** Compte membre (accès à son historique) : null s'il n'en a pas, sinon son statut (invité, actif, suspendu). */
    UserStatus accountStatus
) {
    public static MemberResponse from(Donor d) {
        return from(d, null);
    }

    public static MemberResponse from(Donor d, UserStatus accountStatus) {
        return new MemberResponse(d.getId(), d.getLabel(), d.getFirstName(), d.getLastName(), d.getFullName(),
            d.getMemberRole(), d.getMemberStatus(), d.getEmail(), d.getPhone(), d.getRemark(), accountStatus);
    }
}
