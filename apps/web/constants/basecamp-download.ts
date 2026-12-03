/**
 * Basecamp builds are unsigned until logos-co/logos-basecamp#27 lands. While
 * this is true, the download page shows the macOS Terminal command and the
 * Windows SmartScreen note. Set it to false with the first signed release.
 */
export const BASECAMP_BUILDS_UNSIGNED = true

/**
 * The Linux one-line installer that the download page pipes into `sh`, and
 * links to as "View the script". A path is resolved against the site's own
 * origin.
 *
 * PROTOTYPE: points at the copy in public/scripts/ so the flow can be tested
 * end to end before logos-docs merges the script. Once it has, set this to
 * https://raw.githubusercontent.com/logos-co/logos-docs/main/resources/scripts/install-basecamp.sh
 * and delete the copy.
 */
export const BASECAMP_INSTALL_SCRIPT_URL = '/scripts/install-basecamp.sh'
