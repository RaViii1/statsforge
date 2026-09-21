import { useState, useEffect, useRef, useCallback } from 'react';

const BATCH_SIZE = 8;
const INITIAL_BATCH = 8;

export function useInfiniteScroll<T>(items: T[]) {
  const [visibleCount, setVisibleCount] = useState(INITIAL_BATCH);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const itemsRef = useRef(items);
  itemsRef.current = items;

  const isLoadingMoreRef = useRef(isLoadingMore);
  const hasMoreRef = useRef(false);
  const loadMoreCallbackRef = useRef<() => void>(() => {});
  const observerInstanceRef = useRef<IntersectionObserver | null>(null);
  const sentinelNodeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isLoadingMoreRef.current = isLoadingMore;
  }, [isLoadingMore]);

  const hasMore = visibleCount < items.length;

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  const loadMore = useCallback(() => {
    if (isLoadingMoreRef.current || !hasMoreRef.current) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleCount(prev => Math.min(prev + BATCH_SIZE, itemsRef.current.length));
      setIsLoadingMore(false);
    }, 300);
  }, []);

  useEffect(() => {
    loadMoreCallbackRef.current = loadMore;
  }, [loadMore]);

  const sentinelCallbackRef = useCallback((node: HTMLDivElement | null) => {
    if (observerInstanceRef.current) {
      observerInstanceRef.current.disconnect();
      observerInstanceRef.current = null;
    }

    sentinelNodeRef.current = node;

    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry.isIntersecting && hasMoreRef.current && !isLoadingMoreRef.current) {
          loadMoreCallbackRef.current();
        }
      },
      { rootMargin: '400px', threshold: 0 }
    );

    observer.observe(node);
    observerInstanceRef.current = observer;
  }, []);

  useEffect(() => {
    return () => {
      if (observerInstanceRef.current) {
        observerInstanceRef.current.disconnect();
        observerInstanceRef.current = null;
      }
    };
  }, []);

  return {
    visibleItems: items.slice(0, visibleCount),
    sentinelRef: sentinelCallbackRef,
    isLoadingMore,
    hasMore,
    reset: () => setVisibleCount(INITIAL_BATCH),
  };
}
