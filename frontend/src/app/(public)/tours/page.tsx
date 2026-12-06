'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { SlidersHorizontal, Search } from 'lucide-react';
import { triporaApi } from '@/services/tripora.service';
import { TourCard } from '@/components/tours/TourCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { PaginationMeta } from '@/types/api';

function ToursCatalogContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [filters, setFilters] = useState({
    search: searchParams.get('search') || '',
    destinationId: searchParams.get('destinationId') || '',
    categoryId: searchParams.get('categoryId') || '',
    vendorId: searchParams.get('vendorId') || '',
    tourType: searchParams.get('tourType') || '',
    departureDate: searchParams.get('departureDate') || '',
    minDuration: searchParams.get('minDuration') || '',
    maxDuration: searchParams.get('maxDuration') || '',
    minPriceRupees: searchParams.get('minPriceRupees') || '',
    maxPriceRupees: searchParams.get('maxPriceRupees') || '',
    minRating: searchParams.get('minRating') || '',
    onlyAvailable: searchParams.get('onlyAvailable') === 'true',
    sort: searchParams.get('sort') || 'featured',
    page: Number(searchParams.get('page') || 1),
  });

  useEffect(() => {
    setFilters((prev) => ({
      ...prev,
      search: searchParams.get('search') || '',
      tourType: searchParams.get('tourType') || '',
      departureDate: searchParams.get('departureDate') || '',
      sort: searchParams.get('sort') || 'featured',
    }));
  }, [searchParams]);

  const { data: destinationsRes } = useQuery({
    queryKey: ['filter-destinations'],
    queryFn: () => triporaApi.getDestinations({ limit: '50' }),
  });

  const { data: categoriesRes } = useQuery({
    queryKey: ['filter-categories'],
    queryFn: () => triporaApi.getCategories(),
  });

  const { data: vendorsRes } = useQuery({
    queryKey: ['filter-vendors'],
    queryFn: () => triporaApi.getPublicVendors(),
  });

  const apiParams: Record<string, string | number | boolean | undefined> = {
    search: filters.search || undefined,
    destinationId: filters.destinationId || undefined,
    categoryId: filters.categoryId || undefined,
    vendorId: filters.vendorId || undefined,
    tourType: filters.tourType || undefined,
    departureDate: filters.departureDate || undefined,
    minDuration: filters.minDuration || undefined,
    maxDuration: filters.maxDuration || undefined,
    minPrice: filters.minPriceRupees ? Number(filters.minPriceRupees) * 100 : undefined,
    maxPrice: filters.maxPriceRupees ? Number(filters.maxPriceRupees) * 100 : undefined,
    minRating: filters.minRating || undefined,
    onlyAvailable: filters.onlyAvailable ? 'true' : undefined,
    sort: filters.sort,
    page: filters.page,
    limit: 9,
  };

  const { data: toursRes, isLoading } = useQuery({
    queryKey: ['public-tours-search', apiParams],
    queryFn: () => triporaApi.getTours(apiParams),
  });

  const tours = toursRes?.data ?? [];
  const meta = toursRes?.meta as PaginationMeta | undefined;

  const resetFilters = () => {
    setFilters({
      search: '',
      destinationId: '',
      categoryId: '',
      vendorId: '',
      tourType: '',
      departureDate: '',
      minDuration: '',
      maxDuration: '',
      minPriceRupees: '',
      maxPriceRupees: '',
      minRating: '',
      onlyAvailable: false,
      sort: 'featured',
      page: 1,
    });
    router.replace('/tours');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-navy-900">
            Explore Tour Packages
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Filter verified domestic and international departures across all Tripora operators
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Label className="text-xs text-slate-500">Sort by</Label>
          <Select
            className="w-48"
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value, page: 1 })}
          >
            <option value="featured">Featured</option>
            <option value="popular">Most Popular</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="rating">Highest Rated</option>
            <option value="duration_asc">Shortest Duration</option>
          </Select>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Filters Sidebar */}
        <aside className="space-y-5 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 lg:col-span-3 h-fit">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 font-display font-bold text-navy-900">
              <SlidersHorizontal className="h-4 w-4 text-emerald-600" /> Filters
            </span>
            <button
              onClick={resetFilters}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Reset all
            </button>
          </div>

          <div className="space-y-1.5">
            <Label>Keyword</Label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                className="pl-9"
                placeholder="Search tours..."
                value={filters.search}
                onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Destination</Label>
            <Select
              value={filters.destinationId}
              onChange={(e) => setFilters({ ...filters, destinationId: e.target.value, page: 1 })}
            >
              <option value="">All Destinations</option>
              {(destinationsRes?.data ?? []).map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Tour Type</Label>
            <Select
              value={filters.tourType}
              onChange={(e) => setFilters({ ...filters, tourType: e.target.value, page: 1 })}
            >
              <option value="">All Types</option>
              <option value="DOMESTIC">Domestic</option>
              <option value="INTERNATIONAL">International</option>
              <option value="ADVENTURE">Adventure</option>
              <option value="LUXURY">Luxury</option>
              <option value="CULTURAL">Cultural</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select
              value={filters.categoryId}
              onChange={(e) => setFilters({ ...filters, categoryId: e.target.value, page: 1 })}
            >
              <option value="">All Categories</option>
              {(categoriesRes?.data ?? []).map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Operator / Vendor</Label>
            <Select
              value={filters.vendorId}
              onChange={(e) => setFilters({ ...filters, vendorId: e.target.value, page: 1 })}
            >
              <option value="">All Approved Vendors</option>
              {(vendorsRes?.data ?? []).map((v) => (
                <option key={v._id} value={v._id}>
                  {v.businessName} {v.isInternal ? '(Tripora Direct)' : ''}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Departure Date</Label>
            <Input
              type="date"
              value={filters.departureDate}
              onChange={(e) => setFilters({ ...filters, departureDate: e.target.value, page: 1 })}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Min Days</Label>
              <Input
                type="number"
                min={1}
                placeholder="1"
                value={filters.minDuration}
                onChange={(e) => setFilters({ ...filters, minDuration: e.target.value, page: 1 })}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max Days</Label>
              <Input
                type="number"
                min={1}
                placeholder="14"
                value={filters.maxDuration}
                onChange={(e) => setFilters({ ...filters, maxDuration: e.target.value, page: 1 })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-xs">Min ₹</Label>
              <Input
                type="number"
                min={0}
                placeholder="10000"
                value={filters.minPriceRupees}
                onChange={(e) =>
                  setFilters({ ...filters, minPriceRupees: e.target.value, page: 1 })
                }
              />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Max ₹</Label>
              <Input
                type="number"
                min={0}
                placeholder="200000"
                value={filters.maxPriceRupees}
                onChange={(e) =>
                  setFilters({ ...filters, maxPriceRupees: e.target.value, page: 1 })
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Minimum Rating</Label>
            <Select
              value={filters.minRating}
              onChange={(e) => setFilters({ ...filters, minRating: e.target.value, page: 1 })}
            >
              <option value="">Any Rating</option>
              <option value="4.5">4.5★ &amp; above</option>
              <option value="4">4.0★ &amp; above</option>
              <option value="3">3.0★ &amp; above</option>
            </Select>
          </div>

          <label className="flex items-center gap-2 text-sm text-navy-800">
            <input
              type="checkbox"
              checked={filters.onlyAvailable}
              onChange={(e) =>
                setFilters({ ...filters, onlyAvailable: e.target.checked, page: 1 })
              }
              className="h-4 w-4 rounded accent-emerald-600"
            />
            Only tours with open seats
          </label>
        </aside>

        {/* Results Grid */}
        <div className="lg:col-span-9">
          {isLoading ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 animate-pulse rounded-2xl bg-slate-100" />
              ))}
            </div>
          ) : tours.length === 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-12 text-center">
              <h3 className="font-display text-xl font-bold text-navy-900">
                No matching tours found
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Try clearing some filters or selecting a broader departure window.
              </p>
              <Button variant="outline" className="mt-4" onClick={resetFilters}>
                Clear Filters
              </Button>
            </div>
          ) : (
            <>
              <div className="mb-4 text-sm text-slate-500">
                Showing <strong>{tours.length}</strong> of <strong>{meta?.total ?? tours.length}</strong> curated packages
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {tours.map((tour) => (
                  <TourCard key={tour._id} tour={tour} />
                ))}
              </div>

              {meta && meta.totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <Button
                    variant="outline"
                    disabled={!meta.hasPrev}
                    onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
                  >
                    Previous
                  </Button>
                  <span className="text-sm font-medium text-navy-800">
                    Page {meta.page} of {meta.totalPages}
                  </span>
                  <Button
                    variant="outline"
                    disabled={!meta.hasNext}
                    onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function ToursPage() {
  return (
    <Suspense>
      <ToursCatalogContent />
    </Suspense>
  );
}
