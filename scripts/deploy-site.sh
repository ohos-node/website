#!/usr/bin/env bash
set -euo pipefail

: "${OSS_ENDPOINT:?OSS_ENDPOINT is required}"
: "${OSS_REGION:?OSS_REGION is required}"
: "${OSS_AK:?OSS_AK is required}"
: "${OSS_SK:?OSS_SK is required}"

scope="${1:?Deployment scope is required}"
bucket="${OSS_BUCKET:-ohos-node}"
cache_mutable="${CACHE_MUTABLE:-public,max-age=600}"
cache_stable="${CACHE_STABLE:-public,max-age=3600}"
cache_immutable="${CACHE_IMMUTABLE:-public,max-age=31536000,immutable}"
deployment_cache="${DEPLOY_CACHE:-.cache/deploy/$scope}"
oss_auth=(-e "$OSS_ENDPOINT" -i "$OSS_AK" -k "$OSS_SK" --region "$OSS_REGION")
sync_flags=(--job 16 --no-progress)
for command in ossutil aliyun; do
  command -v "$command" >/dev/null
done

node scripts/prepare-deploy.mjs dist "$deployment_cache" "$scope"
strategy=$(<"$deployment_cache/strategy.txt")

upload_file() {
  local file="$1"
  local cache_control="$2"
  ossutil cp -f "dist/$file" "oss://$bucket/$file" \
    "${sync_flags[@]}" --cache-control "$cache_control" "${oss_auth[@]}"
}

sync_assets() {
  ossutil sync dist/assets/ "oss://$bucket/assets/" -f \
    "${sync_flags[@]}" --cache-control "$cache_immutable" "${oss_auth[@]}"
}

if [[ "$strategy" == "full" ]]; then
  sync_assets
  case "$scope" in
    root)
      for file in github-mark.svg github-mark-white.svg logo.svg robots.txt sitemap.xml; do
        upload_file "$file" "$cache_stable"
      done
      upload_file index.html "$cache_stable"
      ;;
    download)
      for file in github-mark.svg github-mark-white.svg logo.svg; do
        upload_file "$file" "$cache_stable"
      done
      ossutil sync dist/download/ "oss://$bucket/download/" --delete -f \
        "${sync_flags[@]}" --cache-control "$cache_mutable" "${oss_auth[@]}"
      upload_file download/index.html "$cache_stable"
      ;;
    ohos-npm-ports)
      for file in github-mark.svg github-mark-white.svg logo.svg robots.txt sitemap.xml; do
        upload_file "$file" "$cache_stable"
      done
      ossutil sync dist/ohos-npm-ports/ "oss://$bucket/ohos-npm-ports/" --delete -f \
        "${sync_flags[@]}" --cache-control "$cache_mutable" "${oss_auth[@]}"
      for file in robots.txt sitemap.xml; do
        if [[ -f "dist/ohos-npm-ports/$file" ]]; then
          upload_file "ohos-npm-ports/$file" "$cache_stable"
        fi
      done
      upload_file ohos-npm-ports/index.html "$cache_stable"
      ;;
    *)
      echo "Unknown deployment scope: $scope" >&2
      exit 1
      ;;
  esac
else
  entry_files=()
  while IFS= read -r file; do
    [[ -z "$file" ]] && continue
    case "$file" in
      index.html | download/index.html | ohos-npm-ports/index.html)
        entry_files+=("$file")
        continue
        ;;
    esac
    cache_control="$cache_mutable"
    case "$file" in
      assets/*) cache_control="$cache_immutable" ;;
      robots.txt | sitemap.xml | ohos-npm-ports/robots.txt | ohos-npm-ports/sitemap.xml | logo.svg | github-mark.svg | github-mark-white.svg)
        cache_control="$cache_stable"
        ;;
    esac
    upload_file "$file" "$cache_control"
  done <"$deployment_cache/upload.txt"
  for file in "${entry_files[@]}"; do
    upload_file "$file" "$cache_stable"
  done
fi

while IFS= read -r file; do
  [[ -z "$file" || "$file" == assets/* ]] && continue
  if [[ "$strategy" == "full" ]]; then
    case "$scope:$file" in
      download:download/* | ohos-npm-ports:ohos-npm-ports/*) continue ;;
    esac
  fi
  ossutil rm "oss://$bucket/$file" -f "${oss_auth[@]}"
done <"$deployment_cache/remove.txt"

if [[ "${REFRESH_URLS:-true}" == "true" ]]; then
  entry_urls=$(<"$deployment_cache/refresh.txt")
  if [[ -n "$entry_urls" ]]; then
    aliyun cdn RefreshObjectCaches --region "$OSS_REGION" \
      --access-key-id "$OSS_AK" --access-key-secret "$OSS_SK" \
      --ObjectPath "$entry_urls" --ObjectType File
  fi
fi

mv "$deployment_cache/manifest.next.json" "$deployment_cache/manifest.json"
