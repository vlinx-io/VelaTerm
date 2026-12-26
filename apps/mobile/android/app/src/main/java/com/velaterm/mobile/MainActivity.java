package com.velaterm.mobile;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.ServerPath;
import com.velaterm.remote.OtaBundleManager;
import java.io.File;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        File otaDir = OtaBundleManager.getInstance(this).resolveBootBundleDir();
        if (otaDir != null) {
            bridgeBuilder.setServerPath(new ServerPath(ServerPath.PathType.BASE_PATH, otaDir.getAbsolutePath()));
        }
        super.onCreate(savedInstanceState);
        OtaBundleManager.getInstance(this).attachBridge(getBridge());
    }
}
