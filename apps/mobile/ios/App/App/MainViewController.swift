import Capacitor
import UIKit
import VelaRemotePlugin

class MainViewController: CAPBridgeViewController {
    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        if let otaDir = OtaBundleManager.shared.resolveBootBundleURL() {
            descriptor.appLocation = otaDir
        }
        return descriptor
    }

    override open func capacitorDidLoad() {
        OtaBundleManager.shared.attachViewController(self)
    }
}
