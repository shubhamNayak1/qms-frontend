/*
 * "Test as": on a test installation the support account works as another user without signing in again.
 * The choice belongs to one browser tab, so two tabs can be two people. The server decides who may do it.
 */
const KEY = 'qms_test_as';
const USER = 'qms_test_as_user';
export const TEST_AS_HEADER = 'X-Test-As';

export const getTestAs = () => sessionStorage.getItem(KEY);

export const setTestAs = (username) => {
  sessionStorage.removeItem(USER);
  if (username) sessionStorage.setItem(KEY, username); else sessionStorage.removeItem(KEY);
};

// The profile of the person tested, kept apart from that of the one who signed in.
export const testedUser = {
  get: () => sessionStorage.getItem(USER),
  set: (json) => sessionStorage.setItem(USER, json),
};
