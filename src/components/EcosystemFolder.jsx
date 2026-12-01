import Folder from './Folder';
import './EcosystemFolder.css';

export default function EcosystemFolder({ className = '', ...props }) {
  return <Folder {...props} className={`ecosystem-folder ${className}`} />;
}
