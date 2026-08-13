import { useState, useCallback, lazy, Suspense } from 'react';
import StarField from '@/components/StarField';
import Navbar from '@/components/Navbar';
import Hero from '@/components/Hero';
import Masterbar, { TabId } from '@/components/Masterbar';
import { campuses } from '@/data/campusData';
import { useCampus } from '@/context/CampusContext';

// Route-level code splitting: the heavy tabs (Leaflet maps, Three.js AR/VR,
// admin) are loaded on demand so the initial shell stays tiny. Each becomes
// its own chunk fetched only when the user opens that tab.
const CampusMap = lazy(() => import('@/components/CampusMap'));
const HelpDeskTab = lazy(() => import('@/components/tabs/HelpDeskTab'));
const EventsTab = lazy(() => import('@/components/tabs/EventsTab'));
const HeatmapTab = lazy(() => import('@/components/tabs/HeatmapTab'));
const OccupancyTab = lazy(() => import('@/components/tabs/OccupancyTab'));
const IndoorNavTab = lazy(() => import('@/components/tabs/IndoorNavTab'));
const FeedbackTab = lazy(() => import('@/components/tabs/FeedbackTab'));
const AdminTab = lazy(() => import('@/components/tabs/AdminTab'));
const ARVRTab = lazy(() => import('@/components/tabs/ARVRTab'));

const Index = () => {
  const [selectedCampusId, setSelectedCampusId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('navigate');
  const [hoveredCampusId, setHoveredCampusId] = useState<string>('sjce');
  const hoveredCampus = campuses.find(c => c.id === hoveredCampusId) ?? campuses[0];
  const { setCampus } = useCampus();

  const selectedCampus = campuses.find((c) => c.id === selectedCampusId);
  // Map campusData id (sjce/sjit) to context campus type
  const campusForContext = selectedCampus?.id === 'sjce' ? 'SJCE' : selectedCampus?.id === 'sjit' ? 'SJIT' : selectedCampus?.id === 'cit' ? 'CIT' : selectedCampus?.id === 'kpr' ? 'KPR' : null;

  const handleSelectCampus = useCallback((campusId: string) => {
    setSelectedCampusId(campusId);
    setActiveTab('navigate');
    const mapped = campusId === 'sjce' ? 'SJCE' : campusId === 'sjit' ? 'SJIT' : campusId === 'cit' ? 'CIT' : campusId === 'kpr' ? 'KPR' : null;
    if (mapped) setCampus(mapped);
  }, [setCampus]);

  const handleBack = useCallback(() => {
    setSelectedCampusId(null);
    setCampus(null);
  }, [setCampus]);

  const renderTab = () => {
    if (!selectedCampus) return null;
    const tab = (() => {
      switch (activeTab) {
        case 'navigate':
          return <CampusMap campus={selectedCampus} onBack={handleBack} />;
        case 'helpdesk':
          return <HelpDeskTab campus={campusForContext} />;
        case 'events':
          return <EventsTab campus={campusForContext} />;
        case 'heatmap':
          return <HeatmapTab campus={selectedCampus} />;
        case 'occupancy':
          return <OccupancyTab campus={selectedCampus} />;
        case 'indoor':
          return <IndoorNavTab campus={selectedCampus} />;
        case 'feedback':
          return <FeedbackTab campus={selectedCampus} />;
        case 'arvr':
          return <ARVRTab campus={selectedCampus} />;
        case 'admin':
          return <AdminTab />;
        default:
          return null;
      }
    })();
    return tab;
  };

  const tabFallback = (
    <div className="flex items-center justify-center py-24" style={{ minHeight: '50vh' }}>
      <div className="w-6 h-6 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="relative min-h-screen bg-background">
      <StarField />
      <Navbar />

      {!selectedCampus ? (
        <Hero onSelectCampus={handleSelectCampus} hoveredCampus={hoveredCampus} onHoverCampus={setHoveredCampusId} />
      ) : (
        <div className="pt-[70px]">
          <Masterbar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            accentColor={selectedCampus.color}
          />
          <Suspense fallback={tabFallback}>
            {renderTab()}
          </Suspense>
        </div>
      )}
    </div>
  );
};

export default Index;
