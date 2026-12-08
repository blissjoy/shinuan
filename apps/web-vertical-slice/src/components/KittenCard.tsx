/**
 * 一胎卡片：靜態圖（`composeStaticWidgetSnapshot`，不建立 Rive 實例；E6）、性別、花色・毛長、神秘小習慣、罕見緞帶、F-5 暫代標示。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import { useEffect, useState } from 'react';
import { getCardImageUrl } from '../compositing/compose-service';
import { buildKittenCard } from '../view-model/kitten-card';
import { pairClass } from '../view-model/ui-tokens';
import { Chip } from './ui';

type ImageState = { readonly kind: 'loading' } | { readonly kind: 'ready'; readonly url: string } | { readonly kind: 'error'; readonly message: string };

interface KittenCardProps {
  readonly view: KittenView;
  readonly onOpen: () => void;
}

export function KittenCard({ view, onOpen }: KittenCardProps): React.JSX.Element {
  const card = buildKittenCard(view);
  const [img, setImg] = useState<ImageState>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    getCardImageUrl(view).then(
      (url) => alive && setImg({ kind: 'ready', url }),
      (e: unknown) => alive && setImg({ kind: 'error', message: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      alive = false;
    };
  }, [view]);

  return (
    <button
      type="button"
      className={`card kitten-card ${pairClass('card.text')}`}
      onClick={onOpen}
      data-testid={`kitten-card-${card.kittenIndex}`}
      data-kitten-id={card.kittenId}
      data-image-state={img.kind}
    >
      <span className="card-chips-top">
        <Chip pair={card.genderPairId}>{card.genderLabel}</Chip>
        {card.rareLabel ? (
          <Chip pair="chip.butter" testId="rare-ribbon">
            🏅 {card.rareLabel}
          </Chip>
        ) : null}
      </span>
      <span className="card-image-box">
        {img.kind === 'ready' ? <img className="card-image" src={img.url} alt={`${card.title} 小貓靜態圖`} /> : null}
        {img.kind === 'loading' ? <span className={`card-image-status ${pairClass('card.textSecondary')}`}>上色中…</span> : null}
        {img.kind === 'error' ? (
          <span className={`card-image-status ${pairClass('chip.pinkStrong')}`} role="alert" data-testid="card-image-error">
            圖片產生失敗：{img.message}
          </span>
        ) : null}
      </span>
      <span className="card-title">{card.title}</span>
      {card.quirkLabel ? <Chip pair="chip.pink">{card.quirkLabel}</Chip> : null}
      {card.placeholderLabel ? (
        <span className={`placeholder-label ${pairClass('chip.butter')}`} data-testid="placeholder-label">
          {card.placeholderLabel}
        </span>
      ) : null}
    </button>
  );
}
