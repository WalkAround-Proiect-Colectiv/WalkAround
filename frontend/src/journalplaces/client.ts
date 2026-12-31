import { authenticatedRequest } from '../login/api/session';
import { createJournalPlacesApi } from './api';

export const journalPlacesApi = createJournalPlacesApi(authenticatedRequest);
