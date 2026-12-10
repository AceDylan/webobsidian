import { findHeading } from './headings';
import { useStore, noteGeneration } from './store';
import { t } from './i18n';

/** Consume exactly once, only in the editor holding the requested note's current text. */
export function consumeHeadingJump(
  jump: NonNullable<ReturnType<typeof useStore.getState>['headingJump']>,
  doc: string,
  goToLine: (line: number) => void,
) {
  const s = useStore.getState();
  if (s.headingJump !== jump || jump.generation !== noteGeneration() || jump.path !== s.activePath ||
    jump.path !== s.contentPath || s.noteLoading || doc !== s.content.replace(/\r\n?/g, '\n')) return false;
  const match = findHeading(doc, jump.target);
  if (!match) {
    useStore.setState({ headingJump: null });
    s.notify(t('Heading not found: {heading}', { heading: jump.target.text }));
    return false;
  }
  goToLine(match.line);
  useStore.setState({ headingJump: null, mobileDrawer: null });
  return true;
}
