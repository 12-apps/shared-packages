import * as React from 'react';

import { Text } from '../../components/typography/Text';
import { Banner } from '../../components/data-display/Banner';
import { Drawing } from '../../components/data-display/Drawing';
import { CarouselArrows, CarouselIndicators, CarouselThumbnails } from '../../components/data-display/Carousel';
import { DataViewsCopyProvider, DataViewsGrid } from '../../components/data-display/DataViews';
import { FLEET, FLEET_COPY } from '../../components/data-display/FleetMap/FleetMap.fixtures';
import { FleetRoster } from '../../components/data-display/FleetMap/FleetRoster';
import { Image } from '../../components/data-display/Image';
import { Popover } from '../../components/data-display/Popover';
import { Sheet } from '../../components/data-display/Sheet';
import { LazyImage } from '../../components/data-display/LazyImage';
import { Dashboard } from '../../components/layout/Dashboard';
import { ConfirmActionDialog } from '../../components/feedback/ConfirmAction';
import { Dialog } from '../../components/feedback/Dialog';
import { UsableModal } from '../../components/feedback/UsableModal';
import { SonnerProvider } from '../../components/feedback/Sonner';
import { InverseTheme, ToastLayer, ToastSlot, ToastSlotContent, type ToastSlotHandle } from '../../components/feedback/ToastLayer';
import { CommandEmpty, CommandGroup, CommandInput, CommandList, CommandLoading, CommandSeparator } from '../../components/form/Command';
import { FormHoldProvider } from '../../components/form/FormHold';
import { MenubarGroup, MenubarSeparator } from '../../components/form/Menubar';
import { RichTextEditor } from '../../components/form/RichTextEditor';
import { FormContainer, FormErrorSnackbar, SelectField } from '../../components/form/total-form';
import { Drawer } from '../../components/layout/Drawer';
import { AppFrame } from '../../components/layout/AppFrame';
import { BoxImage } from '../../components/layout/BoxImage';
import { ScrollArea } from '../../components/layout/ScrollArea';
import { HtmlFrame } from '../../components/media/HtmlFrame';
import { StageEmbed, StageImage, StageVideo } from '../../components/media/MediaStage';
import { AppHeaderBrand } from '../../components/navigation/AppHeader';
import { InfiniteScroll } from '../../components/utility/InfiniteScroll';
import { Portal, PortalHost } from '../../components/utility/Portal';
import { StorageProvider } from '../../components/utility/Storage';
import { memoryStorage } from '../../components/utility/Storage/Storage.base';
import { PT_BR_CAROUSEL_COPY, PT_BR_CONFIRM_ACTION_COPY, PT_BR_DATA_VIEWS_COPY, PT_BR_USER_AVATAR_COPY } from '../../pt-BR';
import { UiProvider } from '../../provider/UiProvider';
import { AppleIcon, FacebookIcon, GoogleIcon, SocialLoginButton, SocialLoginContainer } from '../../social-login-button';
import { UserAvatar, UserMenu } from '../../user-avatar';

/**
 * The exported parts that no story draws, each one alone: `words-around.parts`
 * reads this file after the part's own stories. A part that gains a story needs
 * no line here.
 */
const none = (): void => undefined;
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
const LINES = [{ id: 'one', label: 'Primeira linha', description: 'O que ela faz' }];
const SLIDES = [{ id: 'one', title: 'Primeiro', content: <span>Primeiro</span> }];
const sample = (render: () => React.ReactNode): { render: () => React.ReactNode } => ({ render });

export const AFrameRow = sample(() => <AppFrame.Row><Text>Palavras na linha</Text></AppFrame.Row>);
export const ABanner = sample(() => <Banner variant="info" dismissLabel="Fechar"><Text>Palavras no aviso</Text></Banner>);
export const ABrand = sample(() => <AppHeaderBrand name="Casa Azul" />);
export const ABoxImage = sample(() => <BoxImage src={PIXEL} alt="Uma foto" />);
export const ALazyImage = sample(() => <LazyImage src={PIXEL} alt="Uma foto" />);
export const AnImage = sample(() => <Image src={PIXEL} alt="Uma foto" />);
export const StageParts = sample(() => (
  <>
    <StageImage src={PIXEL} fit="cover" alt="Uma foto" />
    <StageVideo src="https://example.com/video.mp4" fit="cover" stallSeconds={0} />
    <StageEmbed provider="youtube" videoId="abc" fit="cover" stallSeconds={0} />
  </>
));
export const ADrawing = sample(() => <Drawing svg='<svg viewBox="0 0 1 1"></svg>' width={10} height={10} label="Um traço" />);
export const SomeArrows = sample(() => <CarouselArrows copy={PT_BR_CAROUSEL_COPY} onPrev={none} onNext={none} />);
export const SomeIndicators = sample(() => <CarouselIndicators count={3} activeIndex={0} onSelect={none} variant="numbers" />);
export const SomeThumbnails = sample(() => <CarouselThumbnails items={SLIDES} activeIndex={0} onSelect={none} />);
export const CommandParts = sample(() => (
  <>
    <CommandInput placeholder="Procurar" />
    <CommandList items={LINES} />
    <CommandGroup heading="Grupo" items={LINES} />
    <CommandEmpty message="Nada encontrado" />
    <CommandLoading message="Carregando" />
    <CommandSeparator />
  </>
));
export const MenubarParts = sample(() => (
  <>
    <MenubarGroup label="Arquivo" items={[{ id: 'new', label: 'Novo' }]} />
    <MenubarSeparator />
  </>
));
export const AConfirmDialog = sample(() => (
  <ConfirmActionDialog
    state={{ open: true, pending: false, error: 'Não deu certo', request: none, cancel: none, confirm: none }}
    title="Apagar a linha"
    description="Isto não tem volta"
    confirmText="Apagar"
    typeToConfirm="apagar"
    copy={PT_BR_CONFIRM_ACTION_COPY}
  />
));
export const AGrid = sample(() => (
  <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
    <DataViewsGrid columns={[{ id: 'name', header: 'Nome', accessor: 'name' }]} fields={[]} rows={[{ id: '1', name: 'Ana' }]} getRowId={(row) => row.id} />
  </DataViewsCopyProvider>
));
export const ASpacer = sample(() => <Dashboard><Dashboard.Spacer /></Dashboard>);
export const AnExport = sample(() => (
  <Dashboard>
    <Dashboard.Header title="Vendas"><Dashboard.Export label="Exportar" onExport={none} /></Dashboard.Header>
  </Dashboard>
));
export const SomeFormParts = sample(() => (
  <FormContainer initialValues={{ kind: 'one' }} onSubmit={none}>
    <SelectField name="kind" label="Tipo" options={[{ value: 'one', label: 'Primeiro' }]} />
    <FormErrorSnackbar message="Confira os campos" show />
  </FormContainer>
));
export const AnEditor = sample(() => <RichTextEditor value="<p>Palavras</p>" onChange={none} placeholder="Escreva" />);
export const AHtmlFrame = sample(() => <HtmlFrame html="<p>Palavras</p>" title="Uma página" height={100} />);
export const SomeSocialButtons = sample(() => (
  <SocialLoginContainer title="Entrar" subtitle="Escolha como" showDivider dividerText="ou">
    <SocialLoginButton provider="google" />
  </SocialLoginContainer>
));
export const SomeLogos = sample(() => <><AppleIcon /><FacebookIcon /><GoogleIcon /></>);
export const ARoster = sample(() => (
  <FleetRoster units={FLEET} copy={FLEET_COPY} selectedId={null} onSelect={none} laggingAfterSeconds={30} staleAfterSeconds={120} loading={false} testId="fleet" onKeyDown={none} />
));
export const AnAvatar = sample(() => <UserAvatar name="Ana Lima" />);
export const AUserMenu = sample(() => <UserMenu user={{ name: 'Ana Lima', email: 'ana@example.com' }} onSignOut={none} copy={PT_BR_USER_AVATAR_COPY} />);
export const AnInverseGround = sample(() => <InverseTheme><Text>Palavras claras</Text></InverseTheme>);
function Slotted(): React.JSX.Element {
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  return (
    <>
      <ToastLayer><ToastSlot onReady={setSlot} /></ToastLayer>
      {slot && <ToastSlotContent into={slot}><Text>Palavras no lugar</Text></ToastSlotContent>}
    </>
  );
}
export const ASlot = sample(() => <Slotted />);
export const Providers = sample(() => (
  <UiProvider theme={{ mode: 'light' }}>
    <StorageProvider binding={memoryStorage()}>
      <SonnerProvider dismissLabel="Fechar">
        <FormHoldProvider><Text>Palavras de quem chama</Text></FormHoldProvider>
      </SonnerProvider>
    </StorageProvider>
  </UiProvider>
));
export const AHost = sample(() => (
  <PortalHost>
    <Text>Palavras na página</Text>
    <Portal><Text>Palavras por cima</Text></Portal>
  </PortalHost>
));
export const Scrollers = sample(() => (
  <ScrollArea regionLabel="Lista">
    <InfiniteScroll loadingText="Carregando" endText="Acabou" hasMore={false} loading={false} loadMore={none}>
      <Text>Palavras que rolam</Text>
    </InfiniteScroll>
  </ScrollArea>
));

/** Drawn open, which a story of a closed one does not show. */
export const OpenDialog = sample(() => <Dialog open title="Editar item" onClose={none} closeLabel="Fechar"><Text>Palavras</Text></Dialog>);
export const OpenSheet = sample(() => <Sheet open title="Editar item" closeLabel="Fechar"><Text>Palavras</Text></Sheet>);
export const OpenDrawer = sample(() => <Drawer open onClose={none}><Text>Palavras</Text></Drawer>);
export const OpenModal = sample(() => <UsableModal open title="Editar item" onClose={none} closeLabel="Fechar" backLabel="Voltar"><Text>Palavras</Text></UsableModal>);
export const OpenPopover = sample(() => <Popover open anchorEl={document.body} onClose={none}><Text>Palavras</Text></Popover>);
