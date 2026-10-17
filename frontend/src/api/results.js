import { get } from './http';

export const getResultsStats = (opts) => get('/results/stats/', undefined, opts);
export const getTestResults = (testId, params, opts) => get(`/results/test/${testId}/`, params, opts);
