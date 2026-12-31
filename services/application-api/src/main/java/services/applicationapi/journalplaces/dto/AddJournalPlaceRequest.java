package services.applicationapi.journalplaces.dto;

/** Only the map id and the displayed address come from the client; the rest is read from the map database. */
public record AddJournalPlaceRequest(String poiId, String address) {
}
