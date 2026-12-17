import { Suspense } from 'react';
import { getCachedPublicTours } from '@/lib/data/tours';
import LandingToursBrowser from './LandingToursBrowser';
import ScrollReveal from './ScrollReveal';
import { TourCardsGridSkeleton } from './TourCardSkeleton';

const LANDING_FETCH_COUNT = 48;
const LANDING_SKELETON_COUNT = 9;

async function TourListLoader() {
  const { tours, total } = await getCachedPublicTours(0, LANDING_FETCH_COUNT);

  if (tours.length === 0) {
    return <p className="text-center py-12 text-slate-500">No tours available right now. Check back soon!</p>;
  }

  return <LandingToursBrowser tours={tours} total={total} />;
}

export default function ToursSection() {
  return (
    <section id="tours" className="scroll-mt-20 py-16 lg:py-24 bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <ScrollReveal>
          <div className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-bold uppercase tracking-widest text-coral mb-2">Curated Packages</p>
            <h2 className="text-2xl lg:text-4xl font-extrabold text-slate-900 mb-4 font-display">Latest Tours</h2>
            <p className="text-slate-600 text-sm">
              Experience the best of the Philippines with scheduled packages from verified local organizers.
            </p>
          </div>
        </ScrollReveal>

        <Suspense fallback={<TourCardsGridSkeleton count={LANDING_SKELETON_COUNT} />}>
          <TourListLoader />
        </Suspense>
      </div>
    </section>
  );
}
