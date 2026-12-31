package services.applicationapi.journalplaces.service;

import java.util.List;

/** Finds places by name. Results are not yet checked against the application map. */
public interface PlaceTextSearch {

    record Match(PoiId id, String address) {
    }

    /** Matches in Romania, best first; places near {@code city} are preferred. */
    List<Match> search(String query, String city);
}
