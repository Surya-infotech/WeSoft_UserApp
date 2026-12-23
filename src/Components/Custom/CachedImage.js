import { Image } from 'expo-image';

/**
 * Remote URLs benefit from expo-image disk + memory caching (faster revisits than RN Image).
 * Pass `uri` for network images, or `source` for require() / { uri }.
 */
export default function CachedImage({
    uri,
    source,
    style,
    contentFit = 'cover',
    cachePolicy = 'memory-disk',
    priority = 'normal',
    transition = 120,
    recyclingKey,
    ...rest
}) {
    const trimmed = typeof uri === 'string' ? uri.trim() : uri;
    const resolvedSource =
        source ??
        (trimmed ? { uri: trimmed } : null);

    if (!resolvedSource) return null;

    return (
        <Image
            source={resolvedSource}
            style={style}
            contentFit={contentFit}
            cachePolicy={cachePolicy}
            priority={priority}
            transition={transition}
            recyclingKey={recyclingKey ?? (typeof trimmed === 'string' ? trimmed : undefined)}
            {...rest}
        />
    );
}
