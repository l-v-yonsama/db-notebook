import { library } from "@fortawesome/fontawesome-svg-core";
import {
  faArrowDown,
  faArrowUp,
  faBook,
  faCheck,
  // Baseline comparison verdicts - always rendered as icon + text, never
  // color alone (comparison implementation plan §12).
  faCircleArrowRight,
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faCircleMinus,
  faCirclePlay,
  faCirclePlus,
  faCircleQuestion,
  faCircleXmark,
  faClipboard,
  faCodeCompare,
  faCommentDots,
  faDatabase,
  faEye,
  faFileExcel,
  faFileImage,
  faFileLines,
  faFloppyDisk,
  faLeaf,
  faMagnifyingGlassChart,
  faPencil,
  faPlus,
  faRotate,
  faRotateLeft,
  faSave,
  faSearch,
  faSpinner,
  faTimes,
  faTrash,
  faTriangleExclamation,
  faWandMagicSparkles,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome";
import VirtualList from "@virtual-list/vue";
import { Pane, Splitpanes } from "splitpanes";
import "splitpanes/dist/splitpanes.css";
import { createApp } from "vue";
import vueClickOutsideElement from "vue-click-outside-element";
import App from "./App.vue";
import { numberFormat } from "./directives/numberFormat";

library.add(faArrowUp);
library.add(faArrowDown);
library.add(faBook);
library.add(faCheck);
library.add(faClipboard);
library.add(faCircleArrowRight);
library.add(faCircleCheck);
library.add(faCircleExclamation);
library.add(faCircleInfo);
library.add(faCircleMinus);
library.add(faCirclePlay);
library.add(faCirclePlus);
library.add(faCircleQuestion);
library.add(faCircleXmark);
library.add(faCodeCompare);
library.add(faCommentDots);
library.add(faDatabase);
library.add(faEye);
library.add(faFileExcel);
library.add(faFileImage);
library.add(faFileLines);
library.add(faFloppyDisk);
library.add(faLeaf);
library.add(faMagnifyingGlassChart);
library.add(faPencil);
library.add(faPlus);
library.add(faRotate);
library.add(faRotateLeft);
library.add(faSave);
library.add(faSearch);
library.add(faSpinner);
library.add(faTrash);
library.add(faTimes);
library.add(faTriangleExclamation);
library.add(faWandMagicSparkles);
library.add(faXmark);

const app = createApp(App);
app.directive("number-format", numberFormat);
app.component("Splitpanes", Splitpanes);
app.component("Pane", Pane);
app.component("fa", FontAwesomeIcon);
app.use(vueClickOutsideElement);
app.component("VirtualList", VirtualList);

app.mount("#app");
