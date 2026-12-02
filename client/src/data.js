// FILE: client/src/data.js
// PURPOSE: gives the React pages easy access to the shared lists (colleges, dzongkhags, plans...).
// These lists live in the shared/ folder so the server checks against exactly the same values.
// `export *` passes on everything from shared/constants.js, so pages can write: import { COLLEGES } from '../data'
export * from '../../shared/constants.js'
