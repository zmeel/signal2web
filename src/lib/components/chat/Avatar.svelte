<script lang="ts">
  import { usePhotos } from './photos-context.ts';

  interface Props {
    name: string;
    address: string;
    isSmall?: boolean;
  }

  let { name, address, isSmall = false }: Props = $props();

  const photos = usePhotos();
  let found = $state.raw<{ readonly address: string; readonly photo: string | undefined }>();
  /** One that was shown before is there at once. */
  const photo = $derived(found?.address === address ? found.photo : photos?.findReady(address));

  const words = $derived(name.match(/[\p{L}\p{N}]+/gu) ?? ['?']);
  const initials = $derived(words.slice(0, 2).map((word) => [...word][0]));
  /** Always the same colour for the same contact, also when their name changes. */
  const colour = $derived([...address].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 6);

  /** Shorter than this, somebody is only scrolling past. */
  const shortestLook = 100;

  /** Fetches the photo once somebody can see it, because a list can have hundreds of people. */
  function showPhoto(element: HTMLElement) {
    // Read here, so that this starts again when the avatar is for somebody else.
    const person = address;
    let timer: ReturnType<typeof setTimeout>;
    const show = async () => {
      found = { address: person, photo: await photos?.find(person) };
    };
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      if (entries.at(-1)?.isIntersecting) timer = setTimeout(show, shortestLook);
    });
    if (photos && !photos.findReady(person)) observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }
</script>

<!-- Decoration: the name is always written next to it. -->
<span
  class={{ avatar: true, small: isSmall }}
  data-colour={colour}
  aria-hidden="true"
  {@attach showPhoto}
>
  {#if photo}<img src={photo} alt="" />{:else}{initials.join('')}{/if}
</span>

<style>
  .avatar {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    overflow: hidden;
    border-radius: 50%;
    background: light-dark(#dbe7e4, #2c4a45);
    color: light-dark(#1d4c44, #c9ece4);
    font-weight: 600;
    text-transform: uppercase;
  }

  .small {
    width: 1.5rem;
    height: 1.5rem;
    font-size: 0.625rem;
  }

  img {
    width: 100%;
    height: 100%;
    /* Without this, a wide picture would make its row in the grid higher. */
    min-height: 0;
    object-fit: cover;
  }

  [data-colour='1'] {
    background: light-dark(#e6e1f3, #40385c);
    color: light-dark(#46367a, #ddd3fa);
  }

  [data-colour='2'] {
    background: light-dark(#f6e3d7, #573d2c);
    color: light-dark(#7a3d16, #fadcc7);
  }

  [data-colour='3'] {
    background: light-dark(#dce7f5, #2d425c);
    color: light-dark(#24497a, #cfe2fb);
  }

  [data-colour='4'] {
    background: light-dark(#f5dee6, #5a3141);
    color: light-dark(#7d2947, #fbd3e0);
  }

  [data-colour='5'] {
    background: light-dark(#ece8cf, #494525);
    color: light-dark(#5a510f, #eee6b0);
  }

  /* Letters this small need all the contrast there is. */
  .avatar.small {
    color: var(--text);
  }

  /* These styles have only a few colours. */
  :global(
      :root:is([data-theme^='terminal'], [data-theme='home-computer'], [data-theme='field-guide'])
    )
    .avatar {
    border: 1px solid var(--control-border);
    background: none;
    color: var(--text);
  }
</style>
