import GalaxyView from './GalaxyView';

/** The graph tab is the 星图 galaxy; the Pixi 关系图 was removed in PRD 2.7 (real wikilinks already draw in the galaxy). */
export default function GraphTab() {
  return (
    <div className="graph-tab">
      <GalaxyView />
    </div>
  );
}
