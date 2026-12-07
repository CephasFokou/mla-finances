package org.mla.finance.service;

import org.mla.finance.domain.Donor;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Le nom saisi sur un don désigne-t-il ce donateur ? Comparaison tolérante : sans accents ni casse,
 * mot à mot, et il suffit que chaque mot saisi figure dans un des noms connus du donateur (nom complet,
 * nom usuel, prénom, nom). « arielle », « Arielle N. » ou « Ngo Arielle » désignent donc « Arielle Ngo » ;
 * « Pierette » ne la désigne pas.
 */
final class DonorNames {

    private DonorNames() {
    }

    static boolean sameDonor(String typedName, Donor donor) {
        Set<String> typed = words(typedName);
        if (typed.isEmpty()) {
            return true;
        }
        Set<String> known = Stream.of(donor.getFullName(), donor.getDisplayName(), donor.getFirstName(), donor.getLastName())
            .flatMap(n -> words(n).stream())
            .collect(Collectors.toSet());
        // Une initiale (« N. ») compte si un nom connu commence par cette lettre.
        return typed.stream().allMatch(w -> known.contains(w)
            || (w.length() == 1 && known.stream().anyMatch(k -> k.startsWith(w))));
    }

    static Set<String> words(String name) {
        if (name == null) {
            return Set.of();
        }
        String plain = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase();
        return new HashSet<>(Arrays.stream(plain.split("[^a-z0-9]+")).filter(w -> !w.isBlank()).toList());
    }
}
