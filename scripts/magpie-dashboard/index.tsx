import { NamespaceReader, Navigation, Script } from "scripting"
import { DashboardRootView } from "./components/DashboardRootView"

async function run() {
  await Navigation.present({
    element: (
      <NamespaceReader>
        {(namespace) => (
          <DashboardRootView isHomeScreen={false} zoomNamespace={namespace} />
        )}
      </NamespaceReader>
    ),
    modalPresentationStyle: "overFullScreen",
  })
}

run().finally(() => {
  Script.exit()
})
