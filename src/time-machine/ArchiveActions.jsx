import SpecularButton from '../SpecularButton';
import { linkWithSource } from '../community/account/navigation';
import { timeMachineHref } from './archive-navigation';

export default function ArchiveActions({ album, onSeriesSelect, children }) {
  if (!children && (!album || (album.historical && !album.reportUrl && !album.series))) return null;
  return <nav className="tm-archive-actions" aria-label="活动入口">
    {album && !album.historical && <SpecularButton size="sm"
      href={linkWithSource('/players?event=' + encodeURIComponent(album.eventId))}>活动</SpecularButton>}
    {album?.reportUrl && <SpecularButton size="sm" href={album.reportUrl}
      target="_blank" rel="noopener noreferrer">报道</SpecularButton>}
    {album?.series && <SpecularButton size="sm"
      href={timeMachineHref({ category: album.category, series: album.series })}
      onClick={event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onSeriesSelect(album);
      }}>系列</SpecularButton>}
    {children}
  </nav>;
}
