// Schema migrations. To change the stored shape: bump CURRENT_SCHEMA_VERSION and add
// steps[oldVersion] = (data) => newData. Steps run in order on load and on backup import.

import { AppError } from './errors.js';

export const CURRENT_SCHEMA_VERSION = 1;

const steps = {
  // 1: (data) => ({ ...data, students: data.students.map(...) }),
};

export function migrate(data, fromVersion) {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) {
    throw new AppError('The saved data has an unknown version number.');
  }
  if (fromVersion > CURRENT_SCHEMA_VERSION) {
    throw new AppError('This data was created by a newer version of the app. Please update the app first.');
  }
  let result = data;
  for (let v = fromVersion; v < CURRENT_SCHEMA_VERSION; v += 1) {
    result = steps[v](result);
    result.meta = { ...result.meta, schemaVersion: v + 1 };
  }
  return result;
}
